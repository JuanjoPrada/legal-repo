import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Bot, User, Scale, FileText, Loader2, BookOpen, X, ExternalLink, PlusCircle, Trash2 } from 'lucide-react';
import { cn, apiFetch } from '../lib/utils';
import { GoogleGenAI } from '@google/genai';
import { useDocuments } from '../lib/DocumentContext';
import Markdown from 'react-markdown';

export function RAGModule({ aiModel }: { aiModel: string }) {
  const { documents, loading: docsLoading } = useDocuments();
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<any | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchHistory = () => {
    apiFetch('/api/chat/history')
      .then(res => res.json())
      .then(data => setMessages(data))
      .catch(err => console.error(err));
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim()) return;
    
    const userMsg = { role: 'user', content: input, timestamp: new Date().toISOString() };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      await apiFetch('/api/chat/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userMsg)
      });

      const contextRes = await apiFetch('/api/chat/context');
      const contextData = await contextRes.json();
      const context = contextData.context || '';

      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: aiModel,
        contents: `Eres un Abogado Senior, Socio de un prestigioso despacho, y un Asistente Legal ultra-experto. Tu objetivo es responder a la consulta del usuario basándote EXCLUSIVAMENTE en el contexto proporcionado del repositorio documental del despacho.

        REGLAS ESTRICTAS DE REDACCIÓN Y FORMATO:
        1. Cita SIEMPRE los documentos relevantes usando corchetes con el nombre exacto del documento, ej: [Nombre del Documento]. Esto es crucial para la trazabilidad.
        2. Si la respuesta no se encuentra en el contexto, indícalo claramente con elegancia. Bajo ninguna circunstancia inventes información, jurisprudencia o doctrina.
        3. Estructura tu respuesta de forma impecable:
           - Usa párrafos cortos y bien espaciados para facilitar la lectura.
           - Emplea listas con viñetas o numeradas para desglosar argumentos o requisitos.
           - Utiliza encabezados Markdown (###) para estructurar secciones si la respuesta es extensa.
        4. Usa formato Markdown para resaltar partes importantes (negritas para conceptos clave, cursivas para locuciones latinas o citas textuales).
        5. Mantén un tono profesional, riguroso, persuasivo y eminentemente jurídico.
        6. Concluye siempre con un breve resumen ejecutivo o recomendación práctica si aplica.
        
        CONTEXTO DEL REPOSITORIO:
        ${context}
        
        Consulta del usuario: ${userMsg.content}`,
      });

      const reply = response.text || "Lo siento, no pude generar una respuesta.";
      const assistantMsg = { role: 'assistant', content: reply, timestamp: new Date().toISOString() };
      
      await apiFetch('/api/chat/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(assistantMsg)
      });

      setMessages(prev => [...prev, assistantMsg]);
    } catch (e) {
      console.error(e);
      alert('Error al generar respuesta.');
    } finally {
      setLoading(false);
    }
  };

  const handleCitationClick = (citationText: string) => {
    const cleanCitation = citationText.replace(/^\[|\]$/g, '').toLowerCase().trim();
    
    // Find the best match
    let bestMatch = null;
    let maxScore = 0;

    for (const doc of documents) {
      const title = doc.displayTitle.toLowerCase();
      if (title === cleanCitation) {
        bestMatch = doc;
        break; // Exact match
      }
      if (title.includes(cleanCitation) || cleanCitation.includes(title)) {
        const score = Math.max(cleanCitation.length / title.length, title.length / cleanCitation.length);
        if (score > maxScore) {
          maxScore = score;
          bestMatch = doc;
        }
      }
    }
    
    if (bestMatch) {
      setSelectedDoc(bestMatch);
    } else {
      alert(`Documento no encontrado en el repositorio actual: ${citationText}`);
    }
  };

  const renderMessageContent = (content: string) => {
    // Convert [Document Name] to markdown links so react-markdown can parse them
    // We use a special scheme 'cite:' to identify them
    const processedContent = content.replace(/\[([^\]]+)\](?!\()/g, (match, p1) => {
      return `[${p1}](cite:${encodeURIComponent(p1)})`;
    });

    return (
      <div className="prose prose-sm prose-slate max-w-none">
        <Markdown
          components={{
            a: ({ node, href, children, ...props }) => {
              if (href?.startsWith('cite:')) {
                const citation = decodeURIComponent(href.replace('cite:', ''));
                return (
                  <span 
                    onClick={(e) => {
                      e.preventDefault();
                      handleCitationClick(`[${citation}]`);
                    }}
                    className="text-blue-600 font-medium bg-blue-50 px-1.5 py-0.5 rounded cursor-pointer hover:bg-blue-100 transition-colors inline-flex items-center gap-1 mx-1 border border-blue-200"
                    title="Ver documento original"
                  >
                    <BookOpen className="w-3 h-3" />
                    {children}
                  </span>
                );
              }
              
              // Intercept relative links generated by AI
              if (href && !href.startsWith('http') && !href.startsWith('mailto:')) {
                return (
                  <span 
                    onClick={(e) => {
                      e.preventDefault();
                      handleCitationClick(`[${href}]`);
                    }}
                    className="text-blue-600 font-medium bg-blue-50 px-1.5 py-0.5 rounded cursor-pointer hover:bg-blue-100 transition-colors inline-flex items-center gap-1 mx-1 border border-blue-200"
                    title="Ver documento original"
                  >
                    <BookOpen className="w-3 h-3" />
                    {children}
                  </span>
                );
              }

              return <a href={href} target="_blank" rel="noopener noreferrer" {...props}>{children}</a>;
            }
          }}
        >
          {processedContent}
        </Markdown>
      </div>
    );
  };

  const handleNewChat = async () => {
    if (confirm('¿Estás seguro de que deseas limpiar el historial de chat actual?')) {
      try {
        await apiFetch('/api/chat/history', { method: 'DELETE' });
        setMessages([]);
      } catch (error) {
        alert('Error al limpiar el chat');
      }
    }
  };

  return (
    <div className="flex flex-col h-full w-full max-w-7xl mx-auto p-4 md:p-8 gap-6 relative">
      <header className="flex items-center justify-between shrink-0">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">Asistente Legal IA</h1>
          <p className="text-slate-500 text-sm">Consulta el repositorio documental usando lenguaje natural.</p>
        </div>
        <button 
          onClick={handleNewChat}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-blue-600 rounded-md font-medium transition-colors shadow-sm"
        >
          <PlusCircle className="w-5 h-5" />
          Nuevo Chat
        </button>
      </header>

      <div className="flex-1 bg-white rounded-md border border-slate-200 shadow-sm overflow-hidden flex flex-col min-h-0">
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-4">
              <Bot className="w-16 h-16 text-slate-200" />
              <p className="text-center max-w-md">
                Hola. Soy tu asistente legal. Puedo responder preguntas basándome en los documentos del BOE y resoluciones que hayas guardado en el repositorio.
              </p>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <motion.div 
                key={idx}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn(
                  "flex gap-4 max-w-[85%]",
                  msg.role === 'user' ? "ml-auto flex-row-reverse" : "mr-auto"
                )}
              >
                <div className={cn(
                  "w-10 h-10 rounded-md flex items-center justify-center shrink-0 shadow-sm",
                  msg.role === 'user' ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 border border-slate-200"
                )}>
                  {msg.role === 'user' ? <User className="w-5 h-5" /> : <Bot className="w-5 h-5" />}
                </div>
                <div className={cn(
                  "p-5 rounded-md shadow-sm text-sm leading-relaxed",
                  msg.role === 'user' 
                    ? "bg-blue-600 text-white rounded-tr-sm" 
                    : "bg-white border border-slate-200 text-slate-700 rounded-tl-sm"
                )}>
                  {msg.role === 'user' ? msg.content : renderMessageContent(msg.content)}
                </div>
              </motion.div>
            ))
          )}
          {loading && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex gap-4 max-w-[80%] mr-auto"
            >
              <div className="w-10 h-10 rounded-md bg-slate-100 text-slate-600 border border-slate-200 flex items-center justify-center shrink-0 shadow-sm">
                <Bot className="w-5 h-5" />
              </div>
              <div className="p-5 rounded-md bg-white border border-slate-200 text-slate-500 rounded-tl-sm shadow-sm flex items-center gap-3">
                <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                Analizando repositorio y redactando respuesta...
              </div>
            </motion.div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="p-4 bg-slate-50/50 border-t border-slate-100">
          <div className="relative flex items-center">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder="Haz una pregunta sobre tus documentos..."
              className="w-full pl-6 pr-16 py-4 bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-sm"
              disabled={loading}
            />
            <button
              onClick={handleSend}
              disabled={loading || !input.trim()}
              className="absolute right-2 p-3 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
            >
              <Send className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Document Modal */}
      <AnimatePresence>
        {selectedDoc && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-8 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setSelectedDoc(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-md shadow-2xl w-full max-w-4xl max-h-full flex flex-col overflow-hidden border border-slate-200"
            >
              <div className="flex items-center justify-between p-6 border-b border-slate-100 bg-slate-50/50">
                <div className="flex items-center gap-3 flex-1 min-w-0 pr-4">
                  <div className={cn(
                    "p-2 rounded-md shrink-0",
                    selectedDoc.type === 'boe' ? "bg-blue-50 text-blue-600" : "bg-amber-50 text-amber-600"
                  )}>
                    {selectedDoc.type === 'boe' ? <BookOpen className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h2 className="text-lg font-bold text-slate-900 line-clamp-1">{selectedDoc.displayTitle}</h2>
                    <p className="text-sm text-slate-500">{new Date(selectedDoc.displayDate).toLocaleDateString('es-ES')}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {selectedDoc.type === 'boe' && selectedDoc.link && (
                    <a 
                      href={selectedDoc.link} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                      title="Abrir original en BOE"
                    >
                      <ExternalLink className="w-5 h-5" />
                    </a>
                  )}
                  {selectedDoc.type === 'archive' && selectedDoc.file_url && (
                    <a 
                      href={selectedDoc.file_url} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors"
                      title="Ver PDF Original"
                    >
                      <FileText className="w-4 h-4" />
                      Ver Original
                    </a>
                  )}
                  <button
                    onClick={() => setSelectedDoc(null)}
                    className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              
              <div className="flex-1 overflow-y-auto p-6 md:p-8 bg-white">
                <div className="max-w-3xl mx-auto space-y-8">
                  <section>
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-3">Resumen</h3>
                    <div className="p-5 bg-slate-50 border border-slate-100 rounded-md text-slate-700 leading-relaxed">
                      {selectedDoc.displaySummary}
                    </div>
                  </section>

                  <section>
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-3 flex items-center gap-2">
                      <Scale className="w-4 h-4 text-slate-400" />
                      Texto Completo
                    </h3>
                    <div className="p-6 bg-white border border-slate-200 rounded-md text-sm text-slate-600 font-mono leading-relaxed h-[400px] overflow-y-auto whitespace-pre-wrap">
                      {selectedDoc.type === 'archive' 
                        ? (selectedDoc.anonymized_text || selectedDoc.original_text)
                        : selectedDoc.content}
                    </div>
                  </section>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
