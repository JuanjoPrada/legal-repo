import { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { BOEModule } from './components/BOEModule';
import { ArchiveModule } from './components/ArchiveModule';
import { RAGModule } from './components/RAGModule';
import { AnalyticsModule } from './components/AnalyticsModule';
import { RepositoryModule } from './components/RepositoryModule';
import { DraftingModule } from './components/DraftingModule';
import { TemplatesModule } from './components/TemplatesModule';
import { Login } from './components/Login';
import { DocumentProvider } from './lib/DocumentContext';

export default function App() {
  const [activeModule, setActiveModule] = useState('boe');
  const [user, setUser] = useState<any>(null);
  const [aiModel, setAiModel] = useState<'gemini-3-flash-preview' | 'gemini-3.1-pro-preview'>('gemini-3-flash-preview');
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('siij_token');
    if (token) {
      fetch('/api/auth/me', {
        headers: { 'Authorization': `Bearer ${token}` }
      })
      .then(res => res.json())
      .then(data => {
        if (data.user) setUser(data.user);
      })
      .catch(() => localStorage.removeItem('siij_token'))
      .finally(() => setAuthLoading(false));
    } else {
      setAuthLoading(false);
    }
  }, []);

  const handleLogin = (token: string, userData: any) => {
    localStorage.setItem('siij_token', token);
    setUser(userData);
  };

  const handleLogout = () => {
    localStorage.removeItem('siij_token');
    setUser(null);
  };

  if (authLoading) {
    return <div className="h-screen w-screen flex items-center justify-center bg-slate-50 text-slate-500">Cargando...</div>;
  }

  if (!user) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <DocumentProvider user={user}>
      <div className="flex h-screen bg-slate-50 text-slate-900 overflow-hidden font-sans selection:bg-blue-500/30">
        <Sidebar 
          activeModule={activeModule} 
          setActiveModule={setActiveModule} 
          user={user} 
          onLogout={handleLogout}
          aiModel={aiModel}
          setAiModel={setAiModel}
        />
        
        <main className="flex-1 overflow-y-auto relative bg-slate-50/50">
          {activeModule === 'boe' && <BOEModule aiModel={aiModel} />}
          {activeModule === 'rag' && <RAGModule aiModel={aiModel} />}
          {activeModule === 'drafting' && <DraftingModule aiModel={aiModel} />}
          {activeModule === 'archive' && <ArchiveModule aiModel={aiModel} />}
          {activeModule === 'repository' && <RepositoryModule aiModel={aiModel} />}
          {activeModule === 'analytics' && <AnalyticsModule />}
          {activeModule === 'templates' && <TemplatesModule aiModel={aiModel} />}
        </main>
      </div>
    </DocumentProvider>
  );
}
