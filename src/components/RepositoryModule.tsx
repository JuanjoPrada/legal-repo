import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Filter, FileText, BookOpen, X, ExternalLink, Scale, Trash2, Edit2, Save, Tag, MessageSquare, PenTool } from 'lucide-react';
import { cn } from '../lib/utils';
import { useDocuments } from '../lib/DocumentContext';
import { RAGModule } from './RAGModule';
import { DraftingModule } from './DraftingModule';

export function RepositoryModule({ aiModel }: { aiModel: string }) {
  const { documents, loading, deleteDocument, updateDocument } = useDocuments();
  const [activeTab, setActiveTab] = useState<'documents' | 'rag' | 'drafting'>('documents');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'boe' | 'archive'>('all');
  const [selectedTags, setSelectedTags] = useState<Set<string>>(new Set());
  const [showTags, setShowTags] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<any | null>(null);
  const [editingDoc, setEditingDoc] = useState<any | null>(null);

  // Extract all unique tags/keywords from documents
  const allTags = Array.from(new Set(
    documents.flatMap(doc => 
      doc.keywords ? doc.keywords.split(',').map((k: string) => k.trim()).filter(Boolean) : []
    )
  )).sort();

  const filteredDocs = documents.filter(doc => {
    const matchesType = filterType === 'all' || doc.type === filterType;
    const searchLower = searchQuery.toLowerCase();
    const matchesSearch = 
      doc.displayTitle?.toLowerCase().includes(searchLower) ||
      doc.displaySummary?.toLowerCase().includes(searchLower) ||
      doc.keywords?.toLowerCase().includes(searchLower) ||
      doc.court?.toLowerCase().includes(searchLower) ||
      doc.jurisdiction?.toLowerCase().includes(searchLower);
      
    const docTags = doc.keywords ? doc.keywords.split(',').map((k: string) => k.trim()) : [];
    const matchesTags = selectedTags.size === 0 || Array.from(selectedTags).every(tag => docTags.includes(tag));

    return matchesType && matchesSearch && matchesTags;
  });

  const toggleTag = (tag: string) => {
    const newTags = new Set(selectedTags);
    if (newTags.has(tag)) newTags.delete(tag);
    else newTags.add(tag);
    setSelectedTags(newTags);
  };

  const handleDelete = async (e: React.MouseEvent, doc: any) => {
    e.stopPropagation();
    if (confirm('¿Estás seguro de que deseas eliminar este documento?')) {
      try {
        await deleteDocument(doc.type, doc.id);
        if (selectedDoc?.id === doc.id) setSelectedDoc(null);
      } catch (error) {
        alert('Error al eliminar el documento');
      }
    }
  };

  const handleEditSave = async () => {
    if (!editingDoc) return;
    try {
      const updates = {
        title: editingDoc.type === 'boe' ? editingDoc.displayTitle : undefined,
        filename: editingDoc.type === 'archive' ? editingDoc.displayTitle : undefined,
        summary: editingDoc.displaySummary,
        ruling: editingDoc.ruling,
        court: editingDoc.court,
        jurisdiction: editingDoc.jurisdiction,
        keywords: editingDoc.keywords
      };
      // Remove undefined fields
      Object.keys(updates).forEach(key => updates[key as keyof typeof updates] === undefined && delete updates[key as keyof typeof updates]);

      await updateDocument(editingDoc.type, editingDoc.id, updates);
      setEditingDoc(null);
      setSelectedDoc(null); // Close modal to refresh data
    } catch (error) {
      alert('Error al actualizar el documento');
    }
  };

  return (
    <div className="flex flex-col h-full w-full max-w-7xl mx-auto p-4 md:p-8 gap-6">
      <header className="flex flex-col gap-4 shrink-0">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">Repositorio Central</h1>
          <p className="text-slate-500 text-sm">Accede a todos los documentos, interactúa con el Experto Legal y redacta nuevos escritos.</p>
        </div>
        
        <div className="flex gap-2 border-b border-slate-200 pb-px">
          <button
            onClick={() => setActiveTab('documents')}
            className={cn(
              "px-4 py-2 font-medium text-sm transition-colors relative flex items-center gap-2",
              activeTab === 'documents' ? "text-blue-600" : "text-slate-500 hover:text-slate-900"
            )}
          >
            <BookOpen className="w-4 h-4" />
            Documentos
            {activeTab === 'documents' && (
              <motion.div layoutId="repo-tab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600" />
            )}
          </button>
          <button
            onClick={() => setActiveTab('rag')}
            className={cn(
              "px-4 py-2 font-medium text-sm transition-colors relative flex items-center gap-2",
              activeTab === 'rag' ? "text-blue-600" : "text-slate-500 hover:text-slate-900"
            )}
          >
            <MessageSquare className="w-4 h-4" />
            Experto Legal
            {activeTab === 'rag' && (
              <motion.div layoutId="repo-tab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600" />
            )}
          </button>
          <button
            onClick={() => setActiveTab('drafting')}
            className={cn(
              "px-4 py-2 font-medium text-sm transition-colors relative flex items-center gap-2",
              activeTab === 'drafting' ? "text-blue-600" : "text-slate-500 hover:text-slate-900"
            )}
          >
            <PenTool className="w-4 h-4" />
            Redacción
            {activeTab === 'drafting' && (
              <motion.div layoutId="repo-tab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600" />
            )}
          </button>
        </div>
      </header>

      {activeTab === 'documents' && (
        <>
          <div className="flex flex-col sm:flex-row gap-4 shrink-0">
        <div className="relative flex-1 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por título, resumen, tribunal, keywords..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-sm"
            />
          </div>
          <button 
            onClick={() => setShowTags(!showTags)}
            className={cn(
              "px-4 py-3 rounded-lg border transition-colors flex items-center justify-center gap-2",
              showTags || selectedTags.size > 0 
                ? "bg-blue-50 border-blue-200 text-blue-600" 
                : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50 shadow-sm"
            )}
          >
            <Filter className="w-5 h-5" />
            <span className="hidden md:inline font-medium text-sm">Filtros</span>
          </button>
        </div>
        <div className="flex items-center gap-2 bg-white p-1.5 rounded-lg border border-slate-200 shadow-sm shrink-0 overflow-x-auto">
          <button
            onClick={() => setFilterType('all')}
            className={cn(
              "px-4 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap",
              filterType === 'all' ? "bg-slate-900 text-white shadow-md" : "text-slate-600 hover:bg-slate-50"
            )}
          >
            Todos
          </button>
          <button
            onClick={() => setFilterType('boe')}
            className={cn(
              "px-4 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap flex items-center gap-2",
              filterType === 'boe' ? "bg-blue-100 text-blue-700 shadow-sm" : "text-slate-600 hover:bg-blue-50"
            )}
          >
            <BookOpen className="w-4 h-4" />
            BOE / BORME
          </button>
          <button
            onClick={() => setFilterType('archive')}
            className={cn(
              "px-4 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap flex items-center gap-2",
              filterType === 'archive' ? "bg-amber-100 text-amber-700 shadow-sm" : "text-slate-600 hover:bg-amber-50"
            )}
          >
            <FileText className="w-4 h-4" />
            Smart Archive
          </button>
        </div>
      </div>

      <AnimatePresence>
        {showTags && allTags.length > 0 && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden shrink-0"
          >
            <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm flex flex-col gap-3">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                <Tag className="w-4 h-4" /> Etiquetas Disponibles
              </label>
              <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto">
                {allTags.map(tag => (
                  <button
                    key={tag}
                    onClick={() => toggleTag(tag)}
                    className={cn(
                      "px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors",
                      selectedTags.has(tag) 
                        ? "bg-blue-100 border-blue-200 text-blue-700" 
                        : "bg-slate-50 border-slate-200 text-slate-600 hover:border-blue-300"
                    )}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex-1 overflow-y-auto min-h-0 pb-8">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="bg-white p-6 rounded-md border border-slate-100 shadow-sm h-48 animate-pulse flex flex-col gap-4">
                <div className="flex gap-3">
                  <div className="w-10 h-10 bg-slate-100 rounded-md" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-slate-100 rounded w-3/4" />
                    <div className="h-3 bg-slate-100 rounded w-1/4" />
                  </div>
                </div>
                <div className="space-y-2 flex-1">
                  <div className="h-3 bg-slate-100 rounded w-full" />
                  <div className="h-3 bg-slate-100 rounded w-5/6" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-4">
            <Filter className="w-16 h-16 text-slate-200" />
            <p>No se encontraron documentos que coincidan con tu búsqueda.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            <AnimatePresence>
              {filteredDocs.map((doc, idx) => (
                <motion.div
                  key={`${doc.type}-${doc.id || idx}`}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.2 }}
                  onClick={() => setSelectedDoc(doc)}
                  className="bg-white p-6 rounded-md border border-slate-200 shadow-sm hover:shadow-md transition-all cursor-pointer flex flex-col gap-4 group relative"
                >
                  <div className="flex items-start gap-4">
                    <div className={cn(
                      "p-3 rounded-lg shrink-0 transition-colors",
                      doc.type === 'boe' ? "bg-blue-50 text-blue-600 group-hover:bg-blue-100" : "bg-amber-50 text-amber-600 group-hover:bg-amber-100"
                    )}>
                      {doc.type === 'boe' ? <BookOpen className="w-6 h-6" /> : <FileText className="w-6 h-6" />}
                    </div>
                    <div className="flex-1 min-w-0 pt-1">
                      <h3 className="font-bold text-slate-900 line-clamp-2 leading-tight group-hover:text-blue-600 transition-colors">
                        {doc.displayTitle}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1.5 font-medium flex items-center gap-2">
                        <span className="uppercase tracking-wider">{doc.type}</span>
                        <span className="w-1 h-1 rounded-full bg-slate-300" />
                        <span>{new Date(doc.displayDate).toLocaleDateString('es-ES')}</span>
                      </p>
                    </div>
                  </div>
                  
                  <p className="text-sm text-slate-600 line-clamp-3 leading-relaxed flex-1">
                    {doc.displaySummary}
                  </p>

                  {doc.type === 'archive' && doc.keywords && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {doc.keywords.split(',').slice(0, 3).map((kw: string, i: number) => (
                        <span key={i} className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-medium rounded-md truncate max-w-[100px]">
                          {kw.trim()}
                        </span>
                      ))}
                      {doc.keywords.split(',').length > 3 && (
                        <span className="px-2 py-0.5 bg-slate-50 text-slate-400 text-[10px] font-medium rounded-md">
                          +{doc.keywords.split(',').length - 3}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity flex gap-2">
                    <button 
                      onClick={(e) => { e.stopPropagation(); setEditingDoc(doc); setSelectedDoc(doc); }}
                      className="p-1.5 bg-white text-slate-400 hover:text-blue-600 rounded-lg shadow-sm border border-slate-200"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={(e) => handleDelete(e, doc)}
                      className="p-1.5 bg-white text-slate-400 hover:text-red-600 rounded-lg shadow-sm border border-slate-200"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Document Modal */}
      <AnimatePresence>
        {selectedDoc && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-8 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => { setSelectedDoc(null); setEditingDoc(null); }}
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
                    "p-2 rounded-lg shrink-0",
                    selectedDoc.type === 'boe' ? "bg-blue-50 text-blue-600" : "bg-amber-50 text-amber-600"
                  )}>
                    {selectedDoc.type === 'boe' ? <BookOpen className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    {editingDoc ? (
                      <input 
                        type="text" 
                        value={editingDoc.displayTitle} 
                        onChange={e => setEditingDoc({...editingDoc, displayTitle: e.target.value})}
                        className="w-full text-lg font-bold text-slate-900 bg-white border border-blue-300 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    ) : (
                      <h2 className="text-lg font-bold text-slate-900 line-clamp-1">{selectedDoc.displayTitle}</h2>
                    )}
                    <p className="text-sm text-slate-500">{new Date(selectedDoc.displayDate).toLocaleDateString('es-ES')}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {editingDoc ? (
                    <button onClick={handleEditSave} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors text-sm font-medium">
                      <Save className="w-4 h-4" /> Guardar
                    </button>
                  ) : (
                    <button onClick={() => setEditingDoc(selectedDoc)} className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors">
                      <Edit2 className="w-5 h-5" />
                    </button>
                  )}
                  {selectedDoc.type === 'boe' && selectedDoc.link && !editingDoc && (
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
                  {selectedDoc.type === 'archive' && selectedDoc.file_url && !editingDoc && (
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
                    onClick={() => { setSelectedDoc(null); setEditingDoc(null); }}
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
                    {editingDoc ? (
                      <textarea 
                        value={editingDoc.displaySummary} 
                        onChange={e => setEditingDoc({...editingDoc, displaySummary: e.target.value})}
                        className="w-full p-5 bg-white border border-blue-300 rounded-lg text-slate-700 leading-relaxed min-h-[150px] focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    ) : (
                      <div className="p-5 bg-slate-50 border border-slate-100 rounded-lg text-slate-700 leading-relaxed">
                        {selectedDoc.displaySummary}
                      </div>
                    )}
                  </section>

                  {selectedDoc.type === 'archive' && (
                    <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-4 bg-white border border-slate-200 rounded-md">
                        <span className="text-xs text-slate-400 block mb-1">Jurisdicción</span>
                        {editingDoc ? (
                          <input type="text" value={editingDoc.jurisdiction} onChange={e => setEditingDoc({...editingDoc, jurisdiction: e.target.value})} className="w-full text-sm font-medium text-slate-900 bg-white border-b border-blue-300 focus:outline-none" />
                        ) : (
                          <span className="text-sm font-medium text-slate-900">{selectedDoc.jurisdiction}</span>
                        )}
                      </div>
                      <div className="p-4 bg-white border border-slate-200 rounded-md">
                        <span className="text-xs text-slate-400 block mb-1">Juzgado</span>
                        {editingDoc ? (
                          <input type="text" value={editingDoc.court} onChange={e => setEditingDoc({...editingDoc, court: e.target.value})} className="w-full text-sm font-medium text-slate-900 bg-white border-b border-blue-300 focus:outline-none" />
                        ) : (
                          <span className="text-sm font-medium text-slate-900">{selectedDoc.court}</span>
                        )}
                      </div>
                      <div className="p-4 bg-white border border-slate-200 rounded-md">
                        <span className="text-xs text-slate-400 block mb-1">Fallo</span>
                        {editingDoc ? (
                          <input type="text" value={editingDoc.ruling} onChange={e => setEditingDoc({...editingDoc, ruling: e.target.value})} className="w-full text-sm font-medium text-slate-900 bg-white border-b border-blue-300 focus:outline-none" />
                        ) : (
                          <span className="text-sm font-medium text-slate-900">{selectedDoc.ruling}</span>
                        )}
                      </div>
                      <div className="p-4 bg-white border border-slate-200 rounded-md">
                        <span className="text-xs text-slate-400 block mb-1">Keywords</span>
                        {editingDoc ? (
                          <input type="text" value={editingDoc.keywords} onChange={e => setEditingDoc({...editingDoc, keywords: e.target.value})} className="w-full text-sm font-medium text-slate-900 bg-white border-b border-blue-300 focus:outline-none" />
                        ) : (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {selectedDoc.keywords?.split(',').map((kw: string, i: number) => (
                              <span key={i} className="px-2 py-0.5 bg-slate-100 text-slate-600 text-xs font-medium rounded-md">
                                {kw.trim()}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </section>
                  )}

                  <section>
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-3 flex items-center gap-2">
                      <Scale className="w-4 h-4 text-slate-400" />
                      Texto Completo
                    </h3>
                    <div className="p-6 bg-white border border-slate-200 rounded-lg text-sm text-slate-600 font-mono leading-relaxed h-[400px] overflow-y-auto whitespace-pre-wrap">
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
        </>
      )}

      {activeTab === 'rag' && (
        <div className="flex-1 bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
          <RAGModule aiModel={aiModel} />
        </div>
      )}

      {activeTab === 'drafting' && (
        <div className="flex-1 bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
          <DraftingModule aiModel={aiModel} />
        </div>
      )}
    </div>
  );
}
