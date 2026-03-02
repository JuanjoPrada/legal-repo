import React, { useState, useEffect } from 'react';
import { FileText, Upload, Plus, Save, History, FileSignature, Download, Trash2, Clock } from 'lucide-react';

export function TemplatesModule({ aiModel }: { aiModel: string }) {
  const [activeTab, setActiveTab] = useState<'templates' | 'contracts'>('templates');
  const [templates, setTemplates] = useState<any[]>([]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<any>(null);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [contractData, setContractData] = useState<{key: string, value: string}[]>([{ key: '', value: '' }]);
  const [contractName, setContractName] = useState('');
  const [generating, setGenerating] = useState(false);
  
  useEffect(() => {
    // Fetch templates and contracts from API
    fetchTemplates();
    fetchContracts();
  }, []);

  const fetchTemplates = async () => {
    try {
      const res = await fetch('/api/templates');
      if (res.ok) {
        const data = await res.json();
        setTemplates(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchContracts = async () => {
    try {
      const res = await fetch('/api/contracts');
      if (res.ok) {
        const data = await res.json();
        setContracts(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleUploadTemplate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('document', file);
    formData.append('name', file.name);
    formData.append('version', '1.0');

    try {
      const res = await fetch('/api/templates/upload', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('siij_token')}`
        },
        body: formData
      });
      if (res.ok) {
        fetchTemplates();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleInspectTemplate = async (templateId: string) => {
    try {
      const res = await fetch(`/api/templates/${templateId}/inspect`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('siij_token')}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.placeholders && data.placeholders.length > 0) {
           const newFields = data.placeholders.map((p: string) => ({ key: p, value: '' }));
           setContractData(newFields);
        } else {
           setContractData([{ key: '', value: '' }]);
        }
      }
    } catch (e) {
      console.error(e);
      setContractData([{ key: '', value: '' }]);
    }
  };

  const handleGenerateContract = async () => {
    if (!selectedTemplate) return;
    setGenerating(true);

    const dataObj = contractData.reduce((acc, curr) => {
      if (curr.key) acc[curr.key] = curr.value;
      return acc;
    }, {} as Record<string, string>);

    try {
      const res = await fetch('/api/contracts/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('siij_token')}`
        },
        body: JSON.stringify({
          templateId: selectedTemplate.id,
          data: dataObj,
          contractName: contractName || `Contrato - ${selectedTemplate.name}`
        })
      });
      
      if (res.ok) {
        setShowGenerateModal(false);
        setContractName('');
        setContractData([{ key: '', value: '' }]);
        setActiveTab('contracts');
        fetchContracts();
      } else {
        alert('Error al generar el contrato');
      }
    } catch (e) {
      console.error(e);
      alert('Error de conexión');
    } finally {
      setGenerating(false);
    }
  };

  const addField = () => {
    setContractData([...contractData, { key: '', value: '' }]);
  };

  const updateField = (index: number, field: 'key' | 'value', val: string) => {
    const newData = [...contractData];
    newData[index][field] = val;
    setContractData(newData);
  };

  const removeField = (index: number) => {
    const newData = [...contractData];
    newData.splice(index, 1);
    setContractData(newData);
  };

  return (
    <div className="h-full flex flex-col p-8 gap-8 max-w-7xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Plantillas y Contratos</h1>
          <p className="text-slate-500 mt-2">Gestiona plantillas DOCX, versiones y generación de contratos inteligentes.</p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-blue-600 rounded-md font-medium transition-colors shadow-sm cursor-pointer">
            <Upload className="w-4 h-4" />
            Subir Plantilla DOCX
            <input type="file" accept=".docx" className="hidden" onChange={handleUploadTemplate} />
          </label>
        </div>
      </div>

      <div className="flex bg-slate-100 p-1 rounded-md w-fit border border-slate-200">
        <button 
          onClick={() => setActiveTab('templates')}
          className={`px-6 py-2 rounded-md text-sm font-medium transition-all ${activeTab === 'templates' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
        >
          Plantillas
        </button>
        <button 
          onClick={() => setActiveTab('contracts')}
          className={`px-6 py-2 rounded-md text-sm font-medium transition-all ${activeTab === 'contracts' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
        >
          Contratos Generados
        </button>
      </div>

      <div className="flex-1 bg-white rounded-md border border-slate-200 shadow-sm overflow-hidden flex flex-col">
        {activeTab === 'templates' && (
          <div className="flex-1 p-8 overflow-y-auto">
            {templates.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-4">
                <FileText className="w-16 h-16 text-slate-200" />
                <p className="text-lg font-medium text-slate-600">No hay plantillas disponibles</p>
                <p className="text-sm">Sube una plantilla DOCX para empezar a generar contratos.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {templates.map((template, i) => (
                  <div key={i} className="p-6 border border-slate-200 rounded-md hover:border-blue-400 hover:shadow-md transition-all cursor-pointer group bg-slate-50/30">
                    <div className="flex items-start justify-between mb-4">
                      <div className="p-3 bg-blue-50 text-blue-600 rounded-md">
                        <FileText className="w-6 h-6" />
                      </div>
                      <span className="text-xs font-mono font-medium px-2 py-1 bg-slate-100 text-slate-600 rounded-md border border-slate-200">
                        v{template.version || '1.0'}
                      </span>
                    </div>
                    <h3 className="font-bold text-slate-900 mb-2 truncate text-lg">{template.name}</h3>
                    <p className="text-sm text-slate-500 mb-6 line-clamp-2">{template.description || 'Sin descripción disponible.'}</p>
                    <div className="flex items-center justify-between pt-4 border-t border-slate-200">
                      <button 
                        onClick={() => {
                          setSelectedTemplate(template);
                          setShowGenerateModal(true);
                          handleInspectTemplate(template.id);
                        }}
                        className="text-sm font-medium text-blue-600 hover:text-blue-700 flex items-center gap-2 px-3 py-1.5 hover:bg-blue-50 rounded-md transition-colors"
                      >
                        <FileSignature className="w-4 h-4" />
                        Usar Plantilla
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'contracts' && (
          <div className="flex-1 p-8 overflow-y-auto">
            {contracts.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-4">
                <FileSignature className="w-16 h-16 text-slate-200" />
                <p className="text-lg font-medium text-slate-600">No hay contratos generados</p>
                <p className="text-sm">Usa una plantilla para generar tu primer contrato.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {contracts.map((contract, i) => (
                  <div key={i} className="flex items-center justify-between p-5 border border-slate-200 rounded-md hover:bg-slate-50 transition-colors group">
                    <div className="flex items-center gap-5">
                      <div className="p-3 bg-emerald-50 text-emerald-600 rounded-md border border-emerald-100">
                        <FileSignature className="w-6 h-6" />
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-900 text-lg">{contract.name}</h3>
                        <p className="text-sm text-slate-500 mt-1 flex items-center gap-2">
                          <Clock className="w-3 h-3" />
                          Generado el {new Date(contract.created_at).toLocaleDateString()} a las {new Date(contract.created_at).toLocaleTimeString()}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 opacity-0 group-hover:opacity-100 transition-opacity">
                      <a 
                        href={contract.file_url} 
                        download
                        className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 hover:text-blue-600 rounded-md transition-colors shadow-sm"
                      >
                        <Download className="w-4 h-4" />
                        Descargar
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Generate Modal */}
      {showGenerateModal && selectedTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-md shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h2 className="text-xl font-bold text-slate-900">Generar Contrato</h2>
              <button onClick={() => setShowGenerateModal(false)} className="text-slate-400 hover:text-slate-600">
                <Trash2 className="w-5 h-5 rotate-45" />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Nombre del Contrato</label>
                <input 
                  type="text" 
                  value={contractName}
                  onChange={(e) => setContractName(e.target.value)}
                  placeholder={`Contrato - ${selectedTemplate.name}`}
                  className="w-full p-3 bg-white border border-slate-200 rounded-md focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-3">
                  <label className="block text-sm font-medium text-slate-700">Datos del Contrato (Placeholders)</label>
                  <button onClick={addField} className="text-xs font-medium text-blue-600 hover:text-blue-700 flex items-center gap-1">
                    <Plus className="w-3 h-3" /> Añadir Campo
                  </button>
                </div>
                <div className="space-y-3 bg-slate-50 p-4 rounded-md border border-slate-200">
                  {contractData.map((field, idx) => (
                    <div key={idx} className="flex gap-3">
                      <input 
                        type="text" 
                        placeholder="Clave (ej: nombre_cliente)"
                        value={field.key}
                        onChange={(e) => updateField(idx, 'key', e.target.value)}
                        className="flex-1 p-2 text-sm border border-slate-200 rounded-md focus:border-blue-500 outline-none font-mono"
                      />
                      <input 
                        type="text" 
                        placeholder="Valor"
                        value={field.value}
                        onChange={(e) => updateField(idx, 'value', e.target.value)}
                        className="flex-1 p-2 text-sm border border-slate-200 rounded-md focus:border-blue-500 outline-none"
                      />
                      <button onClick={() => removeField(idx)} className="text-slate-400 hover:text-red-500 p-2">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-slate-500 mt-2">
                  Asegúrate de que las claves coincidan exactamente con los marcadores en tu documento DOCX (ej: {'{nombre_cliente}'}).
                </p>
              </div>
            </div>

            <div className="p-6 border-t border-slate-100 bg-slate-50 flex justify-end gap-3">
              <button 
                onClick={() => setShowGenerateModal(false)}
                className="px-4 py-2 text-slate-600 hover:bg-slate-200 rounded-md font-medium transition-colors"
              >
                Cancelar
              </button>
              <button 
                onClick={handleGenerateContract}
                disabled={generating}
                className="px-6 py-2 bg-blue-600 text-white rounded-md font-medium hover:bg-blue-700 transition-colors shadow-sm disabled:opacity-50 flex items-center gap-2"
              >
                {generating ? 'Generando...' : 'Generar Documento'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
