import express from 'express';
import { createServer as createViteServer } from 'vite';
import multer from 'multer';
import Database from 'better-sqlite3';
import Parser from 'rss-parser';
import { PDFParse } from 'pdf-parse';
import mammoth from 'mammoth';
import fs from 'fs';
import path from 'path';
import admin from 'firebase-admin';
import { GoogleGenAI, Type } from '@google/genai';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const app = express();
const PORT = 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-key-for-preview';

app.use(express.json({ limit: '50mb' }));
app.use('/uploads', express.static('uploads'));
app.use('/uploads', (req, res) => {
  res.status(404).send('Archivo no encontrado o expirado.');
});

// Initialize Firebase Admin
let useFirebase = false;
if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_PRIVATE_KEY && process.env.FIREBASE_CLIENT_EMAIL) {
  try {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
      }),
    });
    useFirebase = true;
    console.log('Firebase Admin initialized successfully.');
  } catch (error) {
    console.error('Firebase initialization error:', error);
  }
} else {
  console.warn('Firebase credentials missing. Using SQLite fallback for preview.');
}

const db = admin.firestore;

// SQLite Fallback
const sqliteDb = new Database('siij.db');
sqliteDb.exec(`
  CREATE TABLE IF NOT EXISTS boe_documents (
    id TEXT PRIMARY KEY,
    title TEXT,
    department TEXT,
    rank TEXT,
    summary TEXT,
    date TEXT,
    link TEXT,
    content TEXT
  );

  CREATE TABLE IF NOT EXISTS archived_documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT,
    original_text TEXT,
    anonymized_text TEXT,
    is_public BOOLEAN,
    upload_date TEXT,
    jurisdiction TEXT,
    court TEXT,
    summary TEXT,
    ruling TEXT,
    keywords TEXT,
    file_url TEXT
  );

  CREATE TABLE IF NOT EXISTS chat_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT,
    content TEXT,
    timestamp TEXT
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE,
    password TEXT,
    name TEXT
  );

  CREATE TABLE IF NOT EXISTS chat_sessions (
    id TEXT PRIMARY KEY,
    user_id INTEGER,
    title TEXT,
    updated_at TEXT
  );

  CREATE TABLE IF NOT EXISTS saved_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    title TEXT,
    content TEXT,
    type TEXT,
    created_at TEXT
  );
  CREATE TABLE IF NOT EXISTS templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    name TEXT,
    description TEXT,
    version TEXT,
    file_url TEXT,
    created_at TEXT
  );
  CREATE TABLE IF NOT EXISTS contracts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    template_id INTEGER,
    name TEXT,
    file_url TEXT,
    created_at TEXT
  );
`);

// Add new columns if they don't exist
try { sqliteDb.exec('ALTER TABLE archived_documents ADD COLUMN file_url TEXT;'); } catch (e) {}
try { sqliteDb.exec('ALTER TABLE archived_documents ADD COLUMN user_id INTEGER;'); } catch (e) {}
try { sqliteDb.exec('ALTER TABLE boe_documents ADD COLUMN user_id INTEGER;'); } catch (e) {}
try { sqliteDb.exec('ALTER TABLE chat_history ADD COLUMN user_id INTEGER;'); } catch (e) {}
try { sqliteDb.exec('ALTER TABLE chat_history ADD COLUMN session_id TEXT;'); } catch (e) {}
try { sqliteDb.exec('ALTER TABLE saved_reports ADD COLUMN user_id INTEGER;'); } catch (e) {}

// Create a default user if none exists
const userCount = sqliteDb.prepare('SELECT COUNT(*) as count FROM users').get() as {count: number};
if (userCount.count === 0) {
  const hash = bcrypt.hashSync('admin123', 10);
  sqliteDb.prepare('INSERT INTO users (email, password, name) VALUES (?, ?, ?)').run('admin@siij.com', hash, 'Javier Socio');
}

// Setup Multer for file uploads
const upload = multer({ dest: 'uploads/' });

// Auth Middleware
const authenticateToken = (req: any, res: any, next: any) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (token == null) return res.status(401).json({ error: 'No token provided' });

  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err) return res.status(403).json({ error: 'Invalid token' });
    req.user = user;
    next();
  });
};

// Auth Routes
app.post('/api/auth/register', (req, res) => {
  const { email, password, name } = req.body;
  try {
    const hash = bcrypt.hashSync(password, 10);
    const info = sqliteDb.prepare('INSERT INTO users (email, password, name) VALUES (?, ?, ?)').run(email, hash, name);
    const token = jwt.sign({ id: info.lastInsertRowid, email, name }, JWT_SECRET, { expiresIn: '24h' });
    res.json({ token, user: { id: info.lastInsertRowid, email, name } });
  } catch (error) {
    res.status(400).json({ error: 'El correo ya está registrado o hubo un error.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  const user = sqliteDb.prepare('SELECT * FROM users WHERE email = ?').get(email) as any;
  
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: 'Credenciales inválidas' });
  }
  
  const token = jwt.sign({ id: user.id, email: user.email, name: user.name }, JWT_SECRET, { expiresIn: '24h' });
  res.json({ token, user: { id: user.id, email: user.email, name: user.name } });
});

app.get('/api/auth/me', (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: 'No token provided' });
  
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    res.json({ user: decoded });
  } catch (e) {
    res.status(401).json({ error: 'Invalid token' });
  }
});

// API Routes

// 1. BOE Module
app.get('/api/boe/feed', authenticateToken, async (req: any, res: any) => {
  try {
    const parser = new Parser();
    const feed = await parser.parseURL('https://www.boe.es/rss/boe.php');
    
    // Also fetch BORME if possible
    let bormeItems: any[] = [];
    try {
      const bormeFeed = await parser.parseURL('https://www.boe.es/rss/borme.php');
      bormeItems = bormeFeed.items.map(item => ({
        id: item.guid || item.link,
        title: `[BORME] ${item.title}`,
        link: item.link,
        date: item.pubDate,
        contentSnippet: item.contentSnippet || item.content || 'Sin contenido disponible.',
      }));
    } catch (e) {
      console.warn("Could not fetch BORME feed");
    }

    const boeItems = feed.items.map(item => ({
      id: item.guid || item.link,
      title: `[BOE] ${item.title}`,
      link: item.link,
      date: item.pubDate,
      contentSnippet: item.contentSnippet || item.content || 'Sin contenido disponible.',
    }));
    
    res.json([...boeItems, ...bormeItems].sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()));
  } catch (error) {
    console.error("Error fetching BOE feed:", error);
    res.json([]);
  }
});

app.post('/api/boe/save', authenticateToken, async (req: any, res: any) => {
  const docData = req.body;
  const userId = req.user.id;
  
  try {
    if (useFirebase) {
      await db().collection('boe_documents').doc(docData.id.replace(/[^a-zA-Z0-9]/g, '_')).set({...docData, user_id: userId});
    } else {
      const stmt = sqliteDb.prepare('INSERT OR REPLACE INTO boe_documents (id, title, department, rank, summary, date, link, content, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
      stmt.run(docData.id, docData.title, docData.department, docData.rank, docData.summary, docData.date, docData.link, docData.content, userId);
    }
    
    res.json({ success: true, message: 'Documento ingerido correctamente.' });
  } catch (error) {
    console.error("Error saving BOE:", error);
    res.status(500).json({ error: 'Error al guardar el documento. ' + (error as Error).message });
  }
});

app.get('/api/boe/saved', authenticateToken, async (req: any, res: any) => {
  const userId = req.user.id;
  try {
    if (useFirebase) {
      const snapshot = await db().collection('boe_documents').where('user_id', '==', userId).get();
      const docs = snapshot.docs.map(doc => doc.data());
      docs.sort((a: any, b: any) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
      res.json(docs);
    } else {
      const stmt = sqliteDb.prepare('SELECT * FROM boe_documents WHERE user_id = ? ORDER BY date DESC');
      res.json(stmt.all(userId));
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error fetching saved BOE documents' });
  }
});

// 2. Archive & Anonymization Module
app.post('/api/archive/parse', authenticateToken, upload.single('document'), async (req: any, res: any) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded.' });
  }

  const originalExt = path.extname(req.file.originalname);
  const newFilename = req.file.filename + originalExt;
  const newPath = path.join('uploads', newFilename);
  
  fs.renameSync(req.file.path, newPath);

  try {
    const dataBuffer = fs.readFileSync(newPath);
    let originalText = '';
    
    if (req.file.originalname.toLowerCase().endsWith('.docx')) {
      const result = await mammoth.extractRawText({ buffer: dataBuffer });
      originalText = result.value || 'Documento sin texto extraíble.';
    } else {
      try {
        const parser = new PDFParse({ data: dataBuffer });
        const pdfData = await parser.getText();
        originalText = pdfData.text || 'Documento sin texto extraíble.';
      } catch (pdfError) {
        throw new Error("El archivo proporcionado no es un PDF válido o está corrupto.");
      }
    }
    
    const fileUrl = `/uploads/${newFilename}`;

    res.json({ 
      success: true, 
      originalText,
      filename: req.file.originalname,
      file_url: fileUrl
    });

  } catch (error) {
    if (fs.existsSync(newPath)) fs.unlinkSync(newPath);
    res.status(500).json({ error: (error as Error).message || 'Error al procesar el documento.' });
  }
});

app.post('/api/archive/save', authenticateToken, async (req: any, res: any) => {
  const docData = req.body;
  const userId = req.user.id;

  try {
    let insertedId = '';
    if (useFirebase) {
      const docRef = await db().collection('archived_documents').add({...docData, user_id: userId});
      insertedId = docRef.id;
    } else {
      const stmt = sqliteDb.prepare(`
        INSERT INTO archived_documents 
        (filename, original_text, anonymized_text, is_public, upload_date, jurisdiction, court, summary, ruling, keywords, file_url, user_id) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const info = stmt.run(
        docData.filename, docData.original_text, docData.anonymized_text, 
        docData.is_public ? 1 : 0, docData.upload_date, docData.jurisdiction, 
        docData.court, docData.summary, docData.ruling, docData.keywords, docData.file_url || null, userId
      );
      insertedId = info.lastInsertRowid.toString();
    }

    res.json({ success: true, id: insertedId });
  } catch (error) {
    console.error("Error saving document:", error);
    res.status(500).json({ error: 'Error al guardar el documento.' });
  }
});

app.get('/api/boe/documents', authenticateToken, async (req: any, res: any) => {
  const userId = req.user.id;
  try {
    if (useFirebase) {
      const snapshot = await db().collection('boe_documents').where('user_id', '==', userId).get();
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      docs.sort((a: any, b: any) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
      res.json(docs);
    } else {
      const stmt = sqliteDb.prepare('SELECT * FROM boe_documents WHERE user_id = ? ORDER BY date DESC');
      res.json(stmt.all(userId));
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error fetching BOE documents' });
  }
});

app.get('/api/archive/documents', authenticateToken, async (req: any, res: any) => {
  const userId = req.user.id;
  try {
    if (useFirebase) {
      const snapshot = await db().collection('archived_documents').where('user_id', '==', userId).get();
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      docs.sort((a: any, b: any) => new Date(b.upload_date || 0).getTime() - new Date(a.upload_date || 0).getTime());
      res.json(docs);
    } else {
      const stmt = sqliteDb.prepare('SELECT * FROM archived_documents WHERE user_id = ? ORDER BY upload_date DESC');
      res.json(stmt.all(userId));
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error fetching archived documents' });
  }
});

// 3. RAG Chat Module
app.get('/api/chat/context', authenticateToken, async (req: any, res: any) => {
  const userId = req.user.id;
  try {
    let boeDocs: any[] = [];
    let archivedDocs: any[] = [];

    if (useFirebase) {
      const boeSnap = await db().collection('boe_documents').where('user_id', '==', userId).limit(5).get();
      boeDocs = boeSnap.docs.map(d => d.data());
      
      const archSnap = await db().collection('archived_documents').where('user_id', '==', userId).limit(5).get();
      archivedDocs = archSnap.docs.map(d => d.data());
    } else {
      boeDocs = sqliteDb.prepare('SELECT title, summary FROM boe_documents WHERE user_id = ? LIMIT 5').all(userId);
      archivedDocs = sqliteDb.prepare('SELECT filename, summary, ruling, court FROM archived_documents WHERE user_id = ? LIMIT 5').all(userId);
    }
    
    let context = "Contexto del Repositorio:\n\n";
    if (boeDocs.length > 0) {
      context += "Documentos BOE:\n" + boeDocs.map((d: any) => `- ${d.title}: ${d.summary}`).join('\n') + "\n\n";
    }
    if (archivedDocs.length > 0) {
      context += "Resoluciones Judiciales:\n" + archivedDocs.map((d: any) => `- ${d.filename} (${d.court}): ${d.summary}. Fallo: ${d.ruling}`).join('\n') + "\n\n";
    }

    res.json({ context });
  } catch (error) {
    console.error("Error fetching context:", error);
    res.status(500).json({ error: 'Error al obtener contexto.' });
  }
});

app.post('/api/chat/save', authenticateToken, async (req: any, res: any) => {
  const { role, content, timestamp, session_id } = req.body;
  const userId = req.user.id;
  const sid = session_id || 'default';
  
  try {
    if (useFirebase) {
      await db().collection('chat_history').add({ role, content, timestamp, user_id: userId, session_id: sid });
    } else {
      sqliteDb.prepare('INSERT INTO chat_history (role, content, timestamp, user_id, session_id) VALUES (?, ?, ?, ?, ?)').run(role, content, timestamp, userId, sid);
    }
    res.json({ success: true });
  } catch (error) {
    console.error("Error saving chat:", error);
    res.status(500).json({ error: 'Error al guardar mensaje.' });
  }
});

app.get('/api/chat/history', authenticateToken, async (req: any, res: any) => {
  const userId = req.user.id;
  const sessionId = req.query.session_id || 'default';
  try {
    if (useFirebase) {
      const snapshot = await db().collection('chat_history')
        .where('user_id', '==', userId)
        .where('session_id', '==', sessionId).get();
      const docs = snapshot.docs.map(doc => doc.data());
      docs.sort((a: any, b: any) => new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime());
      res.json(docs);
    } else {
      const stmt = sqliteDb.prepare('SELECT * FROM chat_history WHERE user_id = ? AND session_id = ? ORDER BY timestamp ASC');
      res.json(stmt.all(userId, sessionId));
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error fetching chat history' });
  }
});

app.delete('/api/chat/history', authenticateToken, async (req: any, res: any) => {
  const userId = req.user.id;
  const sessionId = req.query.session_id || 'default';
  try {
    if (useFirebase) {
      const snapshot = await db().collection('chat_history')
        .where('user_id', '==', userId)
        .where('session_id', '==', sessionId).get();
      const batch = db().batch();
      snapshot.docs.forEach(doc => batch.delete(doc.ref));
      await batch.commit();
    } else {
      sqliteDb.prepare('DELETE FROM chat_history WHERE user_id = ? AND session_id = ?').run(userId, sessionId);
    }
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error deleting chat history' });
  }
});

// Document Management (Edit/Delete)
app.delete('/api/documents/:type/:id', authenticateToken, async (req: any, res: any) => {
  const { type, id } = req.params;
  const userId = req.user.id;
  try {
    if (type === 'boe') {
      if (useFirebase) {
        await db().collection('boe_documents').doc(id).delete();
      } else {
        sqliteDb.prepare('DELETE FROM boe_documents WHERE id = ? AND user_id = ?').run(id, userId);
      }
    } else if (type === 'archive') {
      if (useFirebase) {
        await db().collection('archived_documents').doc(id).delete();
      } else {
        sqliteDb.prepare('DELETE FROM archived_documents WHERE id = ? AND user_id = ?').run(id, userId);
      }
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Error deleting document' });
  }
});

app.put('/api/documents/:type/:id', authenticateToken, async (req: any, res: any) => {
  const { type, id } = req.params;
  const userId = req.user.id;
  const updates = req.body;
  try {
    if (type === 'boe') {
      if (useFirebase) {
        await db().collection('boe_documents').doc(id).update(updates);
      } else {
        const keys = Object.keys(updates).map(k => `${k} = ?`).join(', ');
        const values = Object.values(updates);
        sqliteDb.prepare(`UPDATE boe_documents SET ${keys} WHERE id = ? AND user_id = ?`).run(...values, id, userId);
      }
    } else if (type === 'archive') {
      if (useFirebase) {
        await db().collection('archived_documents').doc(id).update(updates);
      } else {
        const keys = Object.keys(updates).map(k => `${k} = ?`).join(', ');
        const values = Object.values(updates);
        sqliteDb.prepare(`UPDATE archived_documents SET ${keys} WHERE id = ? AND user_id = ?`).run(...values, id, userId);
      }
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Error updating document' });
  }
});

// 4. Analytics Module
app.get('/api/analytics', authenticateToken, async (req: any, res: any) => {
  const userId = req.user.id;
  try {
    let docs: any[] = [];
    
    if (useFirebase) {
      const snapshot = await db().collection('archived_documents').where('user_id', '==', userId).get();
      docs = snapshot.docs.map(doc => doc.data());
    } else {
      docs = sqliteDb.prepare('SELECT court, ruling FROM archived_documents WHERE user_id = ?').all(userId);
    }
    
    const courtStats: Record<string, { court: string, estimado: number, desestimado: number, parcial: number, total: number }> = {};
    
    docs.forEach((doc: any) => {
      const court = doc.court || 'Desconocido';
      const ruling = (doc.ruling || '').toLowerCase();
      
      if (!courtStats[court]) {
        courtStats[court] = { court, estimado: 0, desestimado: 0, parcial: 0, total: 0 };
      }
      
      courtStats[court].total++;
      if (ruling.includes('desestimado')) {
        courtStats[court].desestimado++;
      } else if (ruling.includes('parcial')) {
        courtStats[court].parcial++;
      } else if (ruling.includes('estimado')) {
        courtStats[court].estimado++;
      }
    });
    
    res.json(Object.values(courtStats));
  } catch (error) {
    console.error("Error fetching analytics:", error);
    res.status(500).json({ error: 'Error al obtener analíticas.' });
  }
});

app.post('/api/reports/save', authenticateToken, async (req: any, res: any) => {
  const userId = req.user.id;
  const { title, content, type } = req.body;
  
  try {
    if (useFirebase) {
      await db().collection('saved_reports').add({
        user_id: userId,
        title,
        content,
        type,
        created_at: new Date().toISOString()
      });
    } else {
      sqliteDb.prepare('INSERT INTO saved_reports (user_id, title, content, type, created_at) VALUES (?, ?, ?, ?, ?)').run(
        userId, title, content, type, new Date().toISOString()
      );
    }
    res.json({ success: true });
  } catch (error) {
    console.error("Error saving report:", error);
    res.status(500).json({ error: 'Error al guardar el informe.' });
  }
});

app.get('/api/reports', authenticateToken, async (req: any, res: any) => {
  const userId = req.user.id;
  try {
    let reports = [];
    if (useFirebase) {
      const snapshot = await db().collection('saved_reports').where('user_id', '==', userId).get();
      reports = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      reports.sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
    } else {
      reports = sqliteDb.prepare('SELECT * FROM saved_reports WHERE user_id = ? ORDER BY created_at DESC').all(userId);
    }
    res.json(reports);
  } catch (error) {
    console.error("Error fetching reports:", error);
    res.status(500).json({ error: 'Error al obtener informes.' });
  }
});

app.delete('/api/reports/:id', authenticateToken, async (req: any, res: any) => {
  const userId = req.user.id;
  const { id } = req.params;
  try {
    if (useFirebase) {
      await db().collection('saved_reports').doc(id).delete();
    } else {
      sqliteDb.prepare('DELETE FROM saved_reports WHERE id = ? AND user_id = ?').run(id, userId);
    }
    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting report:", error);
    res.status(500).json({ error: 'Error al eliminar el informe.' });
  }
});

// 6. Templates & Contracts Module
app.get('/api/templates', authenticateToken, async (req: any, res: any) => {
  const userId = req.user.id;
  try {
    if (useFirebase) {
      const snapshot = await db().collection('templates').where('user_id', '==', userId).get();
      res.json(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    } else {
      const stmt = sqliteDb.prepare('SELECT * FROM templates WHERE user_id = ? ORDER BY created_at DESC');
      res.json(stmt.all(userId));
    }
  } catch (error) {
    res.status(500).json({ error: 'Error fetching templates' });
  }
});

app.post('/api/templates/upload', authenticateToken, upload.single('document'), async (req: any, res: any) => {
  const userId = req.user.id;
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  
  const { name, version, description } = req.body;
  const newFilename = `${Date.now()}_${req.file.originalname}`;
  const newPath = path.join('uploads', newFilename);
  fs.renameSync(req.file.path, newPath);
  const fileUrl = `/uploads/${newFilename}`;
  
  try {
    if (useFirebase) {
      await db().collection('templates').add({
        user_id: userId,
        name: name || req.file.originalname,
        description: description || '',
        version: version || '1.0',
        file_url: fileUrl,
        created_at: new Date().toISOString()
      });
    } else {
      sqliteDb.prepare('INSERT INTO templates (user_id, name, description, version, file_url, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
        userId, name || req.file.originalname, description || '', version || '1.0', fileUrl, new Date().toISOString()
      );
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Error saving template' });
  }
});

app.get('/api/contracts', authenticateToken, async (req: any, res: any) => {
  const userId = req.user.id;
  try {
    if (useFirebase) {
      const snapshot = await db().collection('contracts').where('user_id', '==', userId).get();
      res.json(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    } else {
      const stmt = sqliteDb.prepare('SELECT * FROM contracts WHERE user_id = ? ORDER BY created_at DESC');
      res.json(stmt.all(userId));
    }
  } catch (error) {
    res.status(500).json({ error: 'Error fetching contracts' });
  }
});

import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';

app.post('/api/contracts/generate', authenticateToken, async (req: any, res: any) => {
  const userId = req.user.id;
  const { templateId, data, contractName } = req.body;
  
  try {
    let template;
    if (useFirebase) {
      const doc = await db().collection('templates').doc(templateId).get();
      template = { id: doc.id, ...doc.data() };
    } else {
      template = sqliteDb.prepare('SELECT * FROM templates WHERE id = ? AND user_id = ?').get(templateId, userId);
    }

    if (!template) {
      return res.status(404).json({ error: 'Template not found' });
    }

    const templatePath = path.join(process.cwd(), template.file_url);
    if (!fs.existsSync(templatePath)) {
      return res.status(404).json({ error: 'Template file not found on server' });
    }

    const content = fs.readFileSync(templatePath, 'binary');
    const zip = new PizZip(content);
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
    });

    doc.render(data);

    const buf = doc.getZip().generate({
      type: 'nodebuffer',
      compression: 'DEFLATE',
    });

    const newFilename = `contract_${Date.now()}.docx`;
    const newPath = path.join('uploads', newFilename);
    fs.writeFileSync(newPath, buf);
    const fileUrl = `/uploads/${newFilename}`;

    if (useFirebase) {
      await db().collection('contracts').add({
        user_id: userId,
        template_id: templateId,
        name: contractName || `Contrato basado en ${template.name}`,
        file_url: fileUrl,
        created_at: new Date().toISOString()
      });
    } else {
      sqliteDb.prepare('INSERT INTO contracts (user_id, template_id, name, file_url, created_at) VALUES (?, ?, ?, ?, ?)').run(
        userId, templateId, contractName || `Contrato basado en ${template.name}`, fileUrl, new Date().toISOString()
      );
    }

    res.json({ success: true, file_url: fileUrl });
  } catch (error) {
    console.error("Error generating contract:", error);
    res.status(500).json({ error: 'Error generating contract' });
  }
});

app.get('/api/templates/:id/inspect', authenticateToken, async (req: any, res: any) => {
  const userId = req.user.id;
  const { id } = req.params;

  try {
    let template;
    if (useFirebase) {
      const doc = await db().collection('templates').doc(id).get();
      template = { id: doc.id, ...doc.data() };
    } else {
      template = sqliteDb.prepare('SELECT * FROM templates WHERE id = ? AND user_id = ?').get(id, userId);
    }

    if (!template) {
      return res.status(404).json({ error: 'Template not found' });
    }

    const templatePath = path.join(process.cwd(), template.file_url);
    if (!fs.existsSync(templatePath)) {
      return res.status(404).json({ error: 'Template file not found on server' });
    }

    const content = fs.readFileSync(templatePath, 'binary');
    const zip = new PizZip(content);
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
    });
    
    // Simple regex to find tags in the XML content of the document
    const text = zip.files['word/document.xml'].asText();
    const regex = /\{([a-zA-Z0-9_]+)\}/g;
    const matches = new Set();
    let match;
    while ((match = regex.exec(text)) !== null) {
      matches.add(match[1]);
    }

    res.json({ placeholders: Array.from(matches) });
  } catch (error) {
    console.error("Error inspecting template:", error);
    res.status(500).json({ error: 'Error inspecting template' });
  }
});

// Vite middleware for development
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
