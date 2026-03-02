import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FileText, Loader2, CheckSquare, Square, Send, BookOpen, Download, Search, Save, Trash2, Filter, Tag } from 'lucide-react';
import { cn, apiFetch } from '../lib/utils';
import { GoogleGenAI } from '@google/genai';
import Markdown from 'react-markdown';
import { useDocuments } from '../lib/DocumentContext';
// @ts-ignore
import html2pdf from 'html2pdf.js';

export function DraftingModule({ aiModel }: { aiModel: string }) {
  const { documents, loading } = useDocuments();
  const [selectedDocs, setSelectedDocs] = useState<Set<string>>(new Set());
  const [generating, setGenerating] = useState(false);
  const [reportType, setReportType] = useState('Informe de Viabilidad');
  const [customInstructions, setCustomInstructions] = useState('');
  const [report, setReport] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'boe' | 'archive'>('all');
  const [selectedTags, setSelectedTags] = useState<Set<string>>(new Set());
  const [showFilters, setShowFilters] = useState(false);
  const [activeTab, setActiveTab] = useState<'new' | 'saved'>('new');
  const [savedReports, setSavedReports] = useState<any[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  // Extract all unique tags/keywords from documents
  const allTags = Array.from(new Set(
    documents.flatMap(doc => 
      doc.keywords ? doc.keywords.split(',').map((k: string) => k.trim()).filter(Boolean) : []
    )
  )).sort();

  const filteredDocs = documents.filter(doc => {
    const searchLower = searchQuery.toLowerCase();
    const matchesSearch = (
      doc.displayTitle?.toLowerCase().includes(searchLower) ||
      doc.displaySummary?.toLowerCase().includes(searchLower) ||
      doc.keywords?.toLowerCase().includes(searchLower)
    );
    
    const matchesType = filterType === 'all' || doc.type === filterType;
    
    const docTags = doc.keywords ? doc.keywords.split(',').map((k: string) => k.trim()) : [];
    const matchesTags = selectedTags.size === 0 || Array.from(selectedTags).every(tag => docTags.includes(tag));

    return matchesSearch && matchesType && matchesTags;
  });

  const toggleTag = (tag: string) => {
    const newTags = new Set(selectedTags);
    if (newTags.has(tag)) newTags.delete(tag);
    else newTags.add(tag);
    setSelectedTags(newTags);
  };

  const fetchSavedReports = async () => {
    setLoadingReports(true);
    try {
      const res = await apiFetch('/api/reports');
      const data = await res.json();
      setSavedReports(data);
    } catch (error) {
      console.error(error);
    } finally {
      setLoadingReports(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'saved') {
      fetchSavedReports();
    }
  }, [activeTab]);

  const toggleSelection = (id: string) => {
    const newSet = new Set(selectedDocs);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setSelectedDocs(newSet);
  };

  const handleGenerate = async () => {
    if (selectedDocs.size === 0) {
      alert('Selecciona al menos un documento como contexto.');
      return;
    }

    setGenerating(true);
    setReport(null);

    try {
      const contextDocs = documents.filter(doc => selectedDocs.has(doc.id || doc.filename));
      const contextString = contextDocs.map(doc => `
        ---
        TÍTULO: ${doc.displayTitle}
        TIPO: ${doc.type}
        JURISDICCIÓN: ${doc.jurisdiction || 'N/A'}
        JUZGADO: ${doc.court || 'N/A'}
        FALLO: ${doc.ruling || 'N/A'}
        CONTENIDO: ${doc.content || doc.anonymized_text || doc.original_text || doc.displaySummary}
        ---
      `).join('\n');

      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: aiModel,
        contents: `Eres un Abogado Senior, Socio de un prestigioso despacho y un redactor legal ultra-experto. Tu tarea es redactar un "${reportType}" impecable, altamente profesional, persuasivo y estructurado.
        
        Instrucciones adicionales del usuario: ${customInstructions || 'Ninguna.'}
        
        REGLAS ESTRICTAS DE REDACCIÓN Y FORMATO:
        1. Emplea un tono formal, jurídico de alto nivel, riguroso y persuasivo.
        2. Estructura el documento de forma magistral:
           - Usa encabezados claros (H1, H2, H3) para jerarquizar la información.
           - Emplea párrafos cortos y bien espaciados para facilitar la lectura.
           - Utiliza listas con viñetas o numeradas para desglosar argumentos, requisitos o hechos.
        3. Basa tu análisis EXCLUSIVAMENTE en los documentos proporcionados. No inventes doctrina ni jurisprudencia.
        4. Cita explícitamente los documentos relevantes usando su título exacto entre corchetes.
        5. Aplica formato Markdown enriquecido:
           - **Negritas** para conceptos clave, nombres de partes o fallos.
           - *Cursivas* para locuciones latinas, citas textuales o nombres de leyes.
           - > Bloques de cita para extractos literales de sentencias o leyes.
        6. Asegúrate de que el documento tenga una estructura lógica:
           - Encabezamiento formal (si aplica).
           - Introducción o Antecedentes de Hecho.
           - Desarrollo argumental o Fundamentos de Derecho.
           - Conclusión, Suplico o Petición final clara y contundente.
        
        CONTEXTO DOCUMENTAL:
        ${contextString}
        `,
      });

      setReport(response.text || "No se pudo generar el informe.");
    } catch (e) {
      console.error(e);
      alert('Error al generar el informe.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadMarkdown = () => {
    if (!report) return;
    const blob = new Blob([report], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Informe_${new Date().toISOString().split('T')[0]}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadPDF = () => {
    if (!reportRef.current) return;
    
    const element = document.createElement('div');
    
    // Create a professional header
    const headerHTML = `
      <div style="border-bottom: 2px solid #1e293b; padding-bottom: 15px; margin-bottom: 30px; display: flex; justify-content: space-between; align-items: flex-end;">
        <div>
          <h1 style="margin: 0; color: #0f172a; font-size: 24px; font-family: 'Georgia', serif;">${reportType}</h1>
          <p style="margin: 5px 0 0 0; color: #64748b; font-size: 12px; font-family: sans-serif;">Sistema Integrado de Inteligencia Jurídica (SIIJ)</p>
        </div>
        <div style="text-align: right;">
          <p style="margin: 0; color: #475569; font-size: 12px; font-family: sans-serif;">Fecha: ${new Date().toLocaleDateString('es-ES')}</p>
        </div>
      </div>
    `;

    // Wrap the markdown content with specific print styles
    const contentHTML = `
      <div style="font-family: 'Georgia', serif; font-size: 11pt; line-height: 1.6; color: #1e293b; text-align: justify;">
        ${reportRef.current.innerHTML}
      </div>
    `;
    
    // Add a footer
    const footerHTML = `
      <div style="margin-top: 40px; padding-top: 15px; border-top: 1px solid #cbd5e1; text-align: center; font-size: 10px; color: #94a3b8; font-family: sans-serif;">
        Documento generado automáticamente por IA. Este informe es un borrador y debe ser revisado por un profesional del derecho.
      </div>
    `;

    element.innerHTML = headerHTML + contentHTML + footerHTML;
    element.className = 'prose prose-slate max-w-none p-8 bg-white';
    
    // Apply some CSS fixes for the markdown content specifically for PDF
    const style = document.createElement('style');
    style.innerHTML = `
      h1, h2, h3 { color: #0f172a; font-family: 'Helvetica Neue', sans-serif; margin-top: 1.5em; margin-bottom: 0.5em; page-break-after: avoid; }
      h1 { font-size: 18pt; border-bottom: 1px solid #e2e8f0; padding-bottom: 5px; }
      h2 { font-size: 14pt; }
      h3 { font-size: 12pt; }
      p { margin-bottom: 1em; widows: 3; orphans: 3; }
      ul, ol { margin-bottom: 1em; padding-left: 20px; }
      li { margin-bottom: 0.5em; }
      strong { color: #0f172a; }
      blockquote { border-left: 3px solid #cbd5e1; padding-left: 15px; color: #475569; font-style: italic; background-color: #f8fafc; padding: 10px 15px; margin: 15px 0; }
    `;
    element.appendChild(style);
    
    const opt = {
      margin:       [20, 20, 20, 20] as [number, number, number, number],
      filename:     `Informe_${reportType.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`,
      image:        { type: 'jpeg' as const, quality: 0.98 },
      html2canvas:  { scale: 2, windowWidth: 800, useCORS: true, letterRendering: true },
      jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' as const }
    };
    
    html2pdf().set(opt).from(element).save();
  };

  const handleSaveReport = async () => {
    if (!report) return;
    const title = prompt('Introduce un título para el informe:', `${reportType} - ${new Date().toLocaleDateString()}`);
    if (!title) return;

    try {
      const res = await apiFetch('/api/reports/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          content: report,
          type: reportType
        })
      });
      if (res.ok) {
        alert('Informe guardado correctamente.');
        setActiveTab('saved');
      } else {
        throw new Error('Error al guardar');
      }
    } catch (e) {
      console.error(e);
      alert('Error al guardar el informe.');
    }
  };

  const handleDeleteReport = async (id: string) => {
    if (!confirm('¿Eliminar este informe?')) return;
    try {
      const res = await apiFetch(`/api/reports/${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchSavedReports();
        if (report === null) {
          // If we were viewing it, clear it. But we don't have a specific ID for the currently viewed report.
          // Just clear it if we want, or leave it.
        }
      }
    } catch (e) {
      console.error(e);
      alert('Error al eliminar el informe.');
    }
  };

  return (
    <div className="flex flex-col h-full w-full max-w-7xl mx-auto p-4 md:p-8 gap-6">
      <header className="flex flex-col gap-2 shrink-0">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">Redacción e Informes</h1>
          <div className="flex bg-slate-200/50 p-1 rounded-md">
            <button 
              onClick={() => setActiveTab('new')}
              className={cn("px-4 py-1.5 rounded-lg text-sm font-medium transition-colors", activeTab === 'new' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700")}
            >
              Nuevo Informe
            </button>
            <button 
              onClick={() => setActiveTab('saved')}
              className={cn("px-4 py-1.5 rounded-lg text-sm font-medium transition-colors", activeTab === 'saved' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700")}
            >
              Guardados
            </button>
          </div>
        </div>
        <p className="text-slate-500 text-sm">Genera informes legales elaborados, borradores y resúmenes basados en el repositorio.</p>
      </header>

      <div className="flex flex-col lg:flex-row gap-6 flex-1 min-h-0">
        {/* Left Column: Configuration & Selection OR Saved Reports List */}
        <div className="w-full lg:w-1/3 flex flex-col gap-6 overflow-y-auto pr-2">
          
          {activeTab === 'new' ? (
            <>
              {/* Config Panel */}
              <div className="bg-white p-6 rounded-md border border-slate-200 shadow-sm flex flex-col gap-4 shrink-0">
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-blue-600" />
                  Configuración del Informe
                </h2>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-700">Tipo de Documento</label>
                  <select 
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                  >
                    <option value="Informe de Viabilidad">Informe de Viabilidad</option>
                    <option value="Borrador de Demanda">Borrador de Demanda</option>
                    <option value="Borrador de Recurso">Borrador de Recurso</option>
                    <option value="Resumen Ejecutivo">Resumen Ejecutivo</option>
                    <option value="Análisis Jurisprudencial">Análisis Jurisprudencial</option>
                    <option value="Contestación a la Demanda">Contestación a la Demanda</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-700">Instrucciones Adicionales (Opcional)</label>
                  <textarea 
                    value={customInstructions}
                    onChange={(e) => setCustomInstructions(e.target.value)}
                    placeholder="Ej: Enfócate en la prescripción de la acción..."
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none h-24"
                  />
                </div>

                <button
                  onClick={handleGenerate}
                  disabled={generating || selectedDocs.size === 0}
                  className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-md font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed mt-2"
                >
                  {generating ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                  {generating ? 'Generando Informe...' : 'Generar con IA'}
                </button>
              </div>

              {/* Document Selection */}
              <div className="bg-white p-6 rounded-md border border-slate-200 shadow-sm flex flex-col gap-4 flex-1 min-h-[300px]">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <BookOpen className="w-5 h-5 text-blue-600" />
                    Contexto ({selectedDocs.size})
                  </h2>
                </div>

                <div className="relative flex gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Filtrar documentos..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                  <button 
                    onClick={() => setShowFilters(!showFilters)}
                    className={cn(
                      "p-2 rounded-lg border transition-colors flex items-center justify-center",
                      showFilters || filterType !== 'all' || selectedTags.size > 0 
                        ? "bg-blue-50 border-blue-200 text-blue-600" 
                        : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                    )}
                  >
                    <Filter className="w-4 h-4" />
                  </button>
                </div>

                <AnimatePresence>
                  {showFilters && (
                    <motion.div 
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden flex flex-col gap-3"
                    >
                      <div className="flex bg-slate-100 p-1 rounded-lg">
                        <button onClick={() => setFilterType('all')} className={cn("flex-1 py-1 text-xs font-medium rounded-md transition-colors", filterType === 'all' ? "bg-white shadow-sm text-slate-900" : "text-slate-500 hover:text-slate-700")}>Todos</button>
                        <button onClick={() => setFilterType('boe')} className={cn("flex-1 py-1 text-xs font-medium rounded-md transition-colors", filterType === 'boe' ? "bg-white shadow-sm text-blue-700" : "text-slate-500 hover:text-slate-700")}>BOE</button>
                        <button onClick={() => setFilterType('archive')} className={cn("flex-1 py-1 text-xs font-medium rounded-md transition-colors", filterType === 'archive' ? "bg-white shadow-sm text-amber-700" : "text-slate-500 hover:text-slate-700")}>Resoluciones</button>
                      </div>

                      {allTags.length > 0 && (
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                            <Tag className="w-3 h-3" /> Etiquetas
                          </label>
                          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1">
                            {allTags.map(tag => (
                              <button
                                key={tag}
                                onClick={() => toggleTag(tag)}
                                className={cn(
                                  "px-2 py-1 text-[10px] font-medium rounded-md border transition-colors",
                                  selectedTags.has(tag) 
                                    ? "bg-blue-100 border-blue-200 text-blue-700" 
                                    : "bg-white border-slate-200 text-slate-600 hover:border-blue-300"
                                )}
                              >
                                {tag}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
                
                <div className="flex-1 overflow-y-auto space-y-2 pr-2">
                  {loading ? (
                    <div className="flex justify-center p-4"><Loader2 className="w-6 h-6 text-slate-300 animate-spin" /></div>
                  ) : filteredDocs.length === 0 ? (
                    <p className="text-sm text-slate-500 text-center py-4">No hay documentos que coincidan.</p>
                  ) : (
                    filteredDocs.map(doc => {
                      const id = doc.id || doc.filename;
                      const isSelected = selectedDocs.has(id);
                      return (
                        <div 
                          key={id}
                          onClick={() => toggleSelection(id)}
                          className={cn(
                            "p-3 rounded-md border cursor-pointer transition-all flex items-start gap-3 group",
                            isSelected ? "bg-blue-50 border-blue-200" : "bg-white border-slate-200 hover:border-blue-300"
                          )}
                        >
                          <button className="mt-0.5 shrink-0 text-slate-400 group-hover:text-blue-600 transition-colors">
                            {isSelected ? <CheckSquare className="w-5 h-5 text-blue-600" /> : <Square className="w-5 h-5" />}
                          </button>
                          <div className="flex-1 min-w-0">
                            <p className={cn("text-sm font-medium line-clamp-2", isSelected ? "text-blue-900" : "text-slate-700")}>
                              {doc.displayTitle}
                            </p>
                            <p className="text-xs text-slate-500 mt-1 flex items-center gap-2">
                              <span className="uppercase">{doc.type}</span>
                              <span>•</span>
                              <span>{new Date(doc.displayDate).toLocaleDateString('es-ES')}</span>
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="bg-white p-6 rounded-md border border-slate-200 shadow-sm flex flex-col gap-4 flex-1 min-h-[300px]">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Save className="w-5 h-5 text-blue-600" />
                Informes Guardados
              </h2>
              <div className="flex-1 overflow-y-auto space-y-3 pr-2">
                {loadingReports ? (
                  <div className="flex justify-center p-4"><Loader2 className="w-6 h-6 text-slate-300 animate-spin" /></div>
                ) : savedReports.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-4">No hay informes guardados.</p>
                ) : (
                  savedReports.map(rep => (
                    <div 
                      key={rep.id}
                      onClick={() => {
                        setReport(rep.content);
                        setReportType(rep.type);
                      }}
                      className="p-4 rounded-md border border-slate-200 bg-white hover:border-blue-300 cursor-pointer transition-all group relative"
                    >
                      <h3 className="font-bold text-slate-900 line-clamp-1 pr-8">{rep.title}</h3>
                      <p className="text-xs text-slate-500 mt-1 flex items-center gap-2">
                        <span className="uppercase">{rep.type}</span>
                        <span>•</span>
                        <span>{new Date(rep.created_at).toLocaleDateString('es-ES')}</span>
                      </p>
                      <button 
                        onClick={(e) => { e.stopPropagation(); handleDeleteReport(rep.id); }}
                        className="absolute top-4 right-4 text-slate-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

        </div>

        {/* Right Column: Report Output */}
        <div className="w-full lg:w-2/3 bg-white border border-slate-200 rounded-md shadow-sm flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-bold text-slate-900">Resultado Generado</h2>
            {report && (
              <div className="flex gap-2">
                <button 
                  onClick={handleSaveReport}
                  className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors shadow-sm"
                >
                  <Save className="w-4 h-4" />
                  Guardar
                </button>
                <button 
                  onClick={handleDownloadMarkdown}
                  className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  Markdown
                </button>
                <button 
                  onClick={handleDownloadPDF}
                  className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  PDF
                </button>
              </div>
            )}
          </div>
          
          <div className="flex-1 overflow-y-auto p-6 md:p-10 bg-white">
            {generating ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-4">
                <Loader2 className="w-12 h-12 animate-spin text-blue-600" />
                <p className="animate-pulse">Analizando contexto y redactando informe...</p>
              </div>
            ) : report ? (
              <div className="prose prose-slate prose-blue max-w-none" ref={reportRef}>
                <Markdown>{report}</Markdown>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-4">
                <FileText className="w-16 h-16 text-slate-200" />
                <p className="text-center max-w-sm">
                  {activeTab === 'new' 
                    ? 'Selecciona documentos del repositorio y configura el tipo de informe para comenzar la redacción asistida por IA.'
                    : 'Selecciona un informe guardado para visualizarlo.'}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
