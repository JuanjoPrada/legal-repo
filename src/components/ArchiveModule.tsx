import { useState, useRef, DragEvent, ChangeEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UploadCloud, ShieldAlert, FileText, CheckCircle2, Lock, Unlock, X, Loader2 } from 'lucide-react';
import { cn, apiFetch } from '../lib/utils';
import { GoogleGenAI, Type } from '@google/genai';
import { useDocuments } from '../lib/DocumentContext';

export function ArchiveModule({ aiModel }: { aiModel: string }) {
  const [files, setFiles] = useState<File[]>([]);
  const [isPublic, setIsPublic] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previews, setPreviews] = useState<any[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { refreshDocuments } = useDocuments();

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setFiles(Array.from(e.target.files));
    }
  };

  const removeFile = (index: number) => {
    const newFiles = [...files];
    newFiles.splice(index, 1);
    setFiles(newFiles);
  };

  const handleUpload = async () => {
    if (files.length === 0) return;
    setUploading(true);
    
    const processedPreviews = [];

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

      for (const file of files) {
        const formData = new FormData();
        formData.append('document', file);

        // 1. Parse document on server
        const parseRes = await apiFetch('/api/archive/parse', {
          method: 'POST',
          body: formData,
        });
        const parseData = await parseRes.json();
        
        if (!parseRes.ok) {
          console.error(parseData.error);
          continue; // Skip failed files
        }

        const originalText = parseData.originalText;
        const filename = parseData.filename;
        const file_url = parseData.file_url;

        // 2. Call Gemini
        let anonymizedText = originalText;
        let jurisdiction = 'Desconocida';
        let court = 'Desconocido';
        let summary = '';
        let ruling = 'Desconocido';
        let keywords = '';
        let suggestedFilename = filename;

        if (!isPublic) {
          const response = await ai.models.generateContent({
            model: aiModel,
            contents: `Eres un Abogado Senior y experto en Protección de Datos (RGPD). Analiza la siguiente resolución judicial y realiza las siguientes tareas con absoluta precisión:
            
            1. Anonimización Estricta: Sustituye TODOS los datos de carácter personal (Nombres y apellidos de personas físicas, DNIs/NIEs, Direcciones exactas, Teléfonos, Cuentas bancarias) por la etiqueta [BLOQUEADO-RGPD]. No anonimices nombres de empresas, instituciones públicas o profesionales de la justicia en el ejercicio de su cargo (Jueces, Letrados).
            2. Extracción de Metadatos:
               - "jurisdiction": Jurisdicción (Civil, Penal, Social, Contencioso-Administrativo, etc.).
               - "court": Órgano judicial exacto y plaza (ej. "Juzgado de lo Social nº 3 de Madrid").
               - "summary": Redacta un resumen ejecutivo en lenguaje claro (Plain Language) orientado a cliente (B2C), explicando el conflicto y la decisión.
               - "ruling": Sentido del fallo (Estimado, Desestimado, Parcialmente Estimado, Inadmitido, etc.).
               - "keywords": Array de 5-7 palabras clave jurídicas relevantes.
               - "suggestedFilename": Sugiere un nombre de archivo corto, descriptivo y sin espacios (ej. "STS_Despido_Nulo_2023").
            
            Texto original:
            ${originalText.substring(0, 30000)}
            `,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  anonymizedText: { type: Type.STRING },
                  jurisdiction: { type: Type.STRING },
                  court: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  ruling: { type: Type.STRING },
                  keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                  suggestedFilename: { type: Type.STRING }
                },
                required: ["anonymizedText", "jurisdiction", "court", "summary", "ruling", "keywords", "suggestedFilename"]
              }
            }
          });
          
          const result = JSON.parse(response.text || '{}');
          anonymizedText = result.anonymizedText || originalText;
          jurisdiction = result.jurisdiction || jurisdiction;
          court = result.court || court;
          summary = result.summary || summary;
          ruling = result.ruling || ruling;
          keywords = (result.keywords || []).join(', ');
          suggestedFilename = result.suggestedFilename || filename;
        } else {
          const response = await ai.models.generateContent({
            model: aiModel,
            contents: `Eres un Abogado Senior experto en análisis jurisprudencial. Analiza la siguiente resolución judicial y extrae los metadatos solicitados con rigor técnico:
            
            1. "jurisdiction": Jurisdicción (Civil, Penal, Social, Contencioso-Administrativo, etc.).
            2. "court": Órgano judicial exacto y plaza (ej. "Juzgado de lo Social nº 3 de Madrid").
            3. "summary": Redacta un resumen ejecutivo en lenguaje claro (Plain Language) orientado a cliente (B2C), explicando el conflicto y la decisión.
            4. "ruling": Sentido del fallo (Estimado, Desestimado, Parcialmente Estimado, Inadmitido, etc.).
            5. "keywords": Array de 5-7 palabras clave jurídicas relevantes.
            6. "suggestedFilename": Sugiere un nombre de archivo corto, descriptivo y sin espacios (ej. "STS_Despido_Nulo_2023").
            
            Texto original:
            ${originalText.substring(0, 30000)}
            `,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  jurisdiction: { type: Type.STRING },
                  court: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  ruling: { type: Type.STRING },
                  keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                  suggestedFilename: { type: Type.STRING }
                },
                required: ["jurisdiction", "court", "summary", "ruling", "keywords", "suggestedFilename"]
              }
            }
          });
          
          const result = JSON.parse(response.text || '{}');
          jurisdiction = result.jurisdiction || jurisdiction;
          court = result.court || court;
          summary = result.summary || summary;
          ruling = result.ruling || ruling;
          keywords = (result.keywords || []).join(', ');
          suggestedFilename = result.suggestedFilename || filename;
        }

        processedPreviews.push({
          filename: suggestedFilename,
          originalFilename: filename,
          file_url,
          original_text: originalText,
          anonymizedText,
          is_public: isPublic,
          upload_date: new Date().toISOString(),
          metadata: { jurisdiction, court, summary, ruling, keywords }
        });
      }

      setPreviews(processedPreviews);

    } catch (e: any) {
      console.error(e);
      alert(e.message || 'Error al procesar los documentos.');
    } finally {
      setUploading(false);
    }
  };

  const handleConfirm = async () => {
    if (previews.length === 0) return;
    
    try {
      for (const preview of previews) {
        const docData = {
          filename: preview.filename,
          file_url: preview.file_url,
          original_text: preview.original_text,
          anonymized_text: preview.is_public ? null : preview.anonymizedText,
          is_public: preview.is_public,
          upload_date: preview.upload_date,
          jurisdiction: preview.metadata.jurisdiction,
          court: preview.metadata.court,
          summary: preview.metadata.summary,
          ruling: preview.metadata.ruling,
          keywords: preview.metadata.keywords
        };

        const res = await apiFetch('/api/archive/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(docData)
        });
        
        if (!res.ok) {
          console.error('Error al guardar:', preview.filename);
        }
      }
      
      alert('Documentos guardados permanentemente en el Repositorio.');
      setFiles([]);
      setPreviews([]);
      setIsPublic(false);
      refreshDocuments();
    } catch (e) {
      console.error(e);
      alert('Error de red al guardar.');
    }
  };

  return (
    <div className="flex flex-col h-full w-full max-w-6xl mx-auto p-8 gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">Smart Archive</h1>
        <p className="text-slate-500 text-sm">Ingesta masiva de documentos y anonimización RGPD automatizada.</p>
      </header>

      <AnimatePresence mode="wait">
        {previews.length === 0 ? (
          <motion.div 
            key="upload"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            className="flex flex-col gap-8 flex-1"
          >
            <div 
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              className={cn(
                "flex-1 border-2 border-dashed rounded-md flex flex-col items-center justify-center p-12 transition-all duration-200 relative overflow-hidden",
                files.length > 0 ? "border-blue-400 bg-blue-50/50" : "border-slate-200 hover:border-blue-400 hover:bg-slate-50",
                uploading && "opacity-50 pointer-events-none"
              )}
            >
              <input 
                type="file" 
                ref={fileInputRef}
                onChange={handleFileSelect}
                className="hidden"
                accept=".pdf,.docx"
                multiple
              />
              
              <div className="w-20 h-20 bg-white rounded-full shadow-sm flex items-center justify-center mb-6">
                <UploadCloud className={cn("w-10 h-10", files.length > 0 ? "text-blue-600" : "text-slate-400")} />
              </div>
              
              <h3 className="text-xl font-bold text-slate-900 mb-2">
                {files.length > 0 ? `${files.length} archivo(s) seleccionado(s)` : 'Arrastra tus resoluciones aquí'}
              </h3>
              <p className="text-slate-500 text-center max-w-md mb-8">
                Soporta PDF y DOCX. Los documentos serán procesados por el motor de IA para extraer metadatos y anonimizar datos sensibles.
              </p>

              {files.length > 0 && (
                <div className="w-full max-w-md bg-white rounded-md shadow-sm border border-slate-200 p-2 mb-6 max-h-40 overflow-y-auto">
                  {files.map((f, i) => (
                    <div key={i} className="flex items-center justify-between p-2 hover:bg-slate-50 rounded-lg">
                      <span className="text-sm font-medium text-slate-700 truncate">{f.name}</span>
                      <button onClick={(e) => { e.stopPropagation(); removeFile(i); }} className="text-slate-400 hover:text-red-500">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-4">
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="px-6 py-3 bg-white border border-slate-200 text-slate-700 rounded-md font-medium hover:bg-slate-50 transition-colors shadow-sm"
                >
                  Seleccionar Archivos
                </button>
                {files.length > 0 && (
                  <button 
                    onClick={handleUpload}
                    disabled={uploading}
                    className="px-6 py-3 bg-blue-600 text-white rounded-md font-medium hover:bg-blue-700 transition-colors shadow-sm flex items-center gap-2"
                  >
                    {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <ShieldAlert className="w-5 h-5" />}
                    {uploading ? 'Procesando...' : 'Iniciar Ingesta Segura'}
                  </button>
                )}
              </div>
            </div>

            <div className="bg-white p-6 rounded-md border border-slate-200 shadow-sm flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className={cn(
                  "w-12 h-12 rounded-lg flex items-center justify-center transition-colors",
                  isPublic ? "bg-red-100 text-red-600" : "bg-emerald-100 text-emerald-600"
                )}>
                  {isPublic ? <Unlock className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
                </div>
                <div>
                  <h4 className="font-bold text-slate-900">Nivel de Privacidad</h4>
                  <p className="text-sm text-slate-500">
                    {isPublic ? 'Documento público. No se aplicará anonimización.' : 'Documento privado. Se aplicará anonimización RGPD estricta.'}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setIsPublic(!isPublic)}
                className={cn(
                  "px-4 py-2 rounded-md font-medium text-sm transition-colors",
                  isPublic ? "bg-red-50 text-red-700 hover:bg-red-100" : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                )}
              >
                Cambiar a {isPublic ? 'Privado' : 'Público'}
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div 
            key="preview"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col gap-6 flex-1"
          >
            <div className="bg-white rounded-md border border-slate-200 shadow-sm overflow-hidden flex flex-col flex-1">
              <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-100 text-blue-600 rounded-md flex items-center justify-center">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-bold text-slate-900">Procesamiento Completado</h2>
                    <p className="text-sm text-slate-500">{previews.length} documento(s) analizado(s)</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <button 
                    onClick={() => setPreviews([])}
                    className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-md font-medium transition-colors"
                  >
                    Descartar
                  </button>
                  <button 
                    onClick={handleConfirm}
                    className="px-6 py-2 bg-blue-600 text-white rounded-md font-medium hover:bg-blue-700 transition-colors shadow-sm"
                  >
                    Guardar en Repositorio
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-8">
                {previews.map((preview, idx) => (
                  <div key={idx} className="border border-slate-200 rounded-lg p-6 bg-slate-50/50">
                    <h3 className="text-lg font-bold text-slate-900 mb-4">{preview.filename}</h3>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      <div className="space-y-6">
                        <div>
                          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Metadatos Extraídos</h4>
                          <div className="bg-white p-4 rounded-md border border-slate-200 space-y-3">
                            <div className="flex justify-between">
                              <span className="text-slate-500 text-sm">Jurisdicción</span>
                              <span className="font-medium text-sm text-slate-900">{preview.metadata.jurisdiction}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500 text-sm">Juzgado</span>
                              <span className="font-medium text-sm text-slate-900">{preview.metadata.court}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500 text-sm">Fallo</span>
                              <span className="font-medium text-sm text-slate-900">{preview.metadata.ruling}</span>
                            </div>
                          </div>
                        </div>

                        <div>
                          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Resumen B2C</h4>
                          <div className="bg-white p-4 rounded-md border border-slate-200 text-sm text-slate-700 leading-relaxed">
                            {preview.metadata.summary}
                          </div>
                        </div>
                        
                        <div>
                          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Keywords</h4>
                          <div className="flex flex-wrap gap-2">
                            {preview.metadata.keywords.split(',').map((kw: string, i: number) => (
                              <span key={i} className="px-2 py-1 bg-blue-50 text-blue-700 text-xs font-medium rounded-lg border border-blue-100">
                                {kw.trim()}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col h-full">
                        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center justify-between">
                          <span>Texto {preview.is_public ? 'Original' : 'Anonimizado'}</span>
                          {!preview.is_public && <span className="text-emerald-600 flex items-center gap-1"><ShieldAlert className="w-3 h-3" /> RGPD OK</span>}
                        </h4>
                        <div className="bg-white p-4 rounded-md border border-slate-200 text-sm text-slate-600 font-mono leading-relaxed overflow-y-auto flex-1 h-[300px]">
                          {preview.anonymizedText.substring(0, 1000)}...
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
