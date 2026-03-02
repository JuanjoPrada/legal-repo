import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Search, Download, FileText, Building, Tag, Clock } from 'lucide-react';
import { cn, apiFetch } from '../lib/utils';
import { GoogleGenAI, Type } from '@google/genai';
import { useDocuments } from '../lib/DocumentContext';

export function BOEModule({ aiModel }: { aiModel: string }) {
  const { refreshDocuments } = useDocuments();
  const [feed, setFeed] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [ingesting, setIngesting] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'boe' | 'borme'>('all');

  useEffect(() => {
    apiFetch('/api/boe/feed')
      .then(res => res.json())
      .then(data => {
        setFeed(data);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  const handleIngest = async (item: any) => {
    setIngesting(item.id);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const safeContent = item.contentSnippet || item.title;
      
      const response = await ai.models.generateContent({
        model: aiModel,
        contents: `Eres un experto jurista especializado en Derecho Administrativo y análisis del Boletín Oficial del Estado (BOE) y BORME. Tu tarea es analizar la siguiente disposición oficial y extraer la información clave con precisión milimétrica.

        Instrucciones:
        1. "summary": Redacta un resumen ejecutivo de máximo 2 líneas, claro y directo, explicando el objeto y la consecuencia jurídica principal de la disposición.
        2. "department": Identifica el Ministerio, Órgano o Entidad emisora (ej. "Ministerio de Justicia", "Juzgado de lo Social").
        3. "rank": Identifica el rango normativo o tipo de resolución (ej. "Real Decreto", "Ley Orgánica", "Resolución", "Edicto").

        Título: ${item.title}
        Contenido: ${safeContent}`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              department: { type: Type.STRING },
              rank: { type: Type.STRING }
            },
            required: ["summary", "department", "rank"]
          }
        }
      });

      const result = JSON.parse(response.text || '{}');
      const docData = {
        id: item.id || Date.now().toString(),
        title: item.title || 'Sin título',
        department: result.department || 'Desconocido',
        rank: result.rank || 'Desconocido',
        summary: result.summary || safeContent,
        date: item.date || new Date().toISOString(),
        link: item.link || '',
        content: safeContent
      };

      const res = await apiFetch('/api/boe/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(docData)
      });
      
      if (res.ok) {
        alert('Documento ingerido correctamente en el Repositorio.');
        refreshDocuments();
      } else {
        alert('Error al ingerir el documento.');
      }
    } catch (e) {
      console.error(e);
      alert('Error al procesar con IA o guardar.');
    } finally {
      setIngesting(null);
    }
  };

  const filteredFeed = feed.filter(item => {
    const matchesSearch = item.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
      (item.contentSnippet && item.contentSnippet.toLowerCase().includes(searchQuery.toLowerCase()));
    
    if (!matchesSearch) return false;
    
    if (sourceFilter === 'boe') return item.title.includes('[BOE]');
    if (sourceFilter === 'borme') return item.title.includes('[BORME]');
    return true;
  });

  return (
    <div className="flex flex-col h-full w-full max-w-7xl mx-auto p-8 gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">Lectura Inteligente BOE / BORME</h1>
        <p className="text-slate-500 text-sm">Monitorización y extracción de disposiciones oficiales mediante IA.</p>
      </header>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative group flex-1">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <Search className="h-5 w-5 text-slate-400 group-focus-within:text-blue-600 transition-colors" />
          </div>
          <input
            type="text"
            className="block w-full pl-12 pr-4 py-4 bg-white border border-slate-200 rounded-md text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-sm"
            placeholder="Ej: Muéstrame leyes orgánicas sobre extranjería de este mes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <div className="absolute inset-y-0 right-2 flex items-center pr-2">
            <span className="text-xs font-mono text-slate-500 bg-slate-100 px-2 py-1 rounded-md">NLP Filter</span>
          </div>
        </div>
        
        <div className="flex items-center gap-2 bg-white p-1.5 rounded-md border border-slate-200 shadow-sm shrink-0">
          <button
            onClick={() => setSourceFilter('all')}
            className={cn(
              "px-4 py-2 rounded-md text-sm font-medium transition-all",
              sourceFilter === 'all' ? "bg-slate-900 text-white shadow-md" : "text-slate-600 hover:bg-slate-50"
            )}
          >
            Todos
          </button>
          <button
            onClick={() => setSourceFilter('boe')}
            className={cn(
              "px-4 py-2 rounded-md text-sm font-medium transition-all",
              sourceFilter === 'boe' ? "bg-blue-100 text-blue-700 shadow-sm" : "text-slate-600 hover:bg-blue-50"
            )}
          >
            BOE
          </button>
          <button
            onClick={() => setSourceFilter('borme')}
            className={cn(
              "px-4 py-2 rounded-md text-sm font-medium transition-all",
              sourceFilter === 'borme' ? "bg-amber-100 text-amber-700 shadow-sm" : "text-slate-600 hover:bg-amber-50"
            )}
          >
            BORME
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto pr-2 space-y-4 pb-20">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-md p-6 flex flex-col gap-4 shadow-sm">
              <div className="h-6 w-3/4 skeleton rounded-md"></div>
              <div className="flex gap-4">
                <div className="h-4 w-24 skeleton rounded-md"></div>
                <div className="h-4 w-32 skeleton rounded-md"></div>
              </div>
              <div className="h-16 w-full skeleton rounded-md mt-2"></div>
            </div>
          ))
        ) : filteredFeed.length === 0 ? (
          <div className="text-center py-20 text-slate-500">No se encontraron disposiciones.</div>
        ) : (
          filteredFeed.map((item, i) => (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              key={item.id} 
              className="bg-white border border-slate-200 hover:border-slate-300 rounded-md p-6 flex flex-col gap-5 transition-all shadow-sm hover:shadow-md"
            >
              <div className="flex justify-between items-start gap-4">
                <h3 className="text-lg font-medium text-slate-900 leading-snug flex-1">
                  {item.title}
                </h3>
                <a 
                  href={item.link} 
                  target="_blank" 
                  rel="noreferrer"
                  className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors shrink-0"
                  title="Ver original"
                >
                  <FileText className="w-5 h-5" />
                </a>
              </div>
              
              <div className="flex flex-wrap gap-3 text-xs font-medium">
                <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                  <Building className="w-3.5 h-3.5 text-slate-500" />
                  Ministerio
                </span>
                <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                  <Tag className="w-3.5 h-3.5 text-blue-600" />
                  Rango Legal
                </span>
                <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                  {new Date(item.date).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' })}
                </span>
              </div>

              <p className="text-sm text-slate-600 leading-relaxed line-clamp-2">
                {item.contentSnippet || "Sin resumen disponible. Ingiere el documento para generar un resumen con IA."}
              </p>

              <div className="pt-4 border-t border-slate-100 flex justify-end">
                <button
                  onClick={() => handleIngest(item)}
                  disabled={ingesting === item.id}
                  className={cn(
                    "flex items-center gap-2 px-5 py-2.5 rounded-md text-sm font-medium transition-all",
                    ingesting === item.id 
                      ? "bg-slate-100 text-slate-400 cursor-not-allowed" 
                      : "bg-blue-600 hover:bg-blue-700 text-white shadow-sm shadow-blue-500/20"
                  )}
                >
                  {ingesting === item.id ? (
                    <>
                      <div className="w-4 h-4 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" />
                      Ingiriendo...
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      Ingerir a mi Repositorio
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
}
