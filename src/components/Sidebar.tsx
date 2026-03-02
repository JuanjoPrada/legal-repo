import { useState } from 'react';
import { motion } from 'framer-motion';
import { BookOpen, FileText, MessageSquare, BarChart3, Menu, X, Scale, PenTool, LogOut, Zap, BrainCircuit } from 'lucide-react';
import { cn } from '../lib/utils';

interface SidebarProps {
  activeModule: string;
  setActiveModule: (module: string) => void;
  user: any;
  onLogout: () => void;
  aiModel: 'gemini-3-flash-preview' | 'gemini-3.1-pro-preview';
  setAiModel: (model: 'gemini-3-flash-preview' | 'gemini-3.1-pro-preview') => void;
}

export function Sidebar({ activeModule, setActiveModule, user, onLogout, aiModel, setAiModel }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  const navItems = [
    { id: 'boe', label: 'Lectura BOE', icon: BookOpen },
    { id: 'rag', label: 'Asistente Legal IA', icon: MessageSquare },
    { id: 'drafting', label: 'Redacción Informes', icon: FileText },
    { id: 'archive', label: 'Smart Archive', icon: FileText },
    { id: 'repository', label: 'Repositorio', icon: BookOpen },
    { id: 'templates', label: 'Plantillas y Contratos', icon: PenTool },
    { id: 'analytics', label: 'Legal Analytics', icon: BarChart3 },
  ];

  return (
    <motion.div 
      initial={{ width: 280 }}
      animate={{ width: collapsed ? 80 : 280 }}
      transition={{ duration: 0.3, ease: 'easeInOut' }}
      className="h-screen bg-white border-r border-slate-200 flex flex-col sticky top-0 shadow-sm z-10"
    >
      <div className="p-4 flex items-center justify-between border-b border-slate-100 h-16">
        {!collapsed && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            className="flex items-center gap-2 text-blue-700"
          >
            <Scale className="w-6 h-6" />
            <span className="font-display font-bold text-lg tracking-wide text-slate-900">SIIJ</span>
          </motion.div>
        )}
        {collapsed && (
          <div className="w-full flex justify-center text-blue-700">
            <Scale className="w-6 h-6" />
          </div>
        )}
        <button 
          onClick={() => setCollapsed(!collapsed)}
          className="text-slate-400 hover:text-slate-700 transition-colors absolute right-4"
        >
          {collapsed ? <Menu className="w-5 h-5" /> : <X className="w-5 h-5" />}
        </button>
      </div>

      <nav className="flex-1 py-6 flex flex-col gap-2 px-3 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeModule === item.id;
          
          return (
            <button
              key={item.id}
              onClick={() => setActiveModule(item.id)}
              className={cn(
                "flex items-center gap-3 px-3 py-3 rounded-md transition-all duration-200 group relative",
                isActive 
                  ? "bg-blue-50 text-blue-700" 
                  : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
              )}
            >
              <Icon className={cn("w-5 h-5 shrink-0", isActive ? "text-blue-600" : "text-slate-400 group-hover:text-slate-600")} />
              {!collapsed && (
                <span className="font-medium text-sm whitespace-nowrap">{item.label}</span>
              )}
              {isActive && !collapsed && (
                <motion.div 
                  layoutId="active-indicator"
                  className="absolute left-0 w-1 h-6 bg-blue-600 rounded-r-full"
                />
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex flex-col gap-4">
        {!collapsed && (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1">Motor IA</span>
            <div className="flex bg-slate-200/50 p-1 rounded-md">
              <button
                onClick={() => setAiModel('gemini-3-flash-preview')}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-all",
                  aiModel === 'gemini-3-flash-preview' ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-slate-700"
                )}
                title="Rápido y eficiente"
              >
                <Zap className="w-3.5 h-3.5" />
                Flash
              </button>
              <button
                onClick={() => setAiModel('gemini-3.1-pro-preview')}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-medium transition-all",
                  aiModel === 'gemini-3.1-pro-preview' ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-slate-700"
                )}
                title="Razonamiento profundo"
              >
                <BrainCircuit className="w-3.5 h-3.5" />
                Pro
              </button>
            </div>
          </div>
        )}
        
        {collapsed && (
          <div className="flex justify-center">
            <button
              onClick={() => setAiModel(aiModel === 'gemini-3-flash-preview' ? 'gemini-3.1-pro-preview' : 'gemini-3-flash-preview')}
              className="p-2 rounded-md bg-blue-50 text-blue-700"
              title={aiModel === 'gemini-3-flash-preview' ? 'Flash (Click para Pro)' : 'Pro (Click para Flash)'}
            >
              {aiModel === 'gemini-3-flash-preview' ? <Zap className="w-5 h-5" /> : <BrainCircuit className="w-5 h-5" />}
            </button>
          </div>
        )}

        <div className="h-px bg-slate-200/60 w-full" />

        <div className={cn("flex items-center justify-between", collapsed ? "flex-col gap-4" : "")}>
          <div className={cn("flex items-center gap-3", collapsed ? "justify-center" : "")}>
            <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center shrink-0 border border-blue-200 shadow-sm text-blue-700">
              <span className="text-xs font-bold">{user?.name?.charAt(0) || 'U'}</span>
            </div>
            {!collapsed && (
              <div className="flex flex-col overflow-hidden">
                <span className="text-sm font-medium text-slate-900 truncate">{user?.name || 'Usuario'}</span>
                <span className="text-xs text-slate-500 truncate">{user?.email || ''}</span>
              </div>
            )}
          </div>
          
          <button 
            onClick={onLogout}
            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
            title="Cerrar sesión"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
