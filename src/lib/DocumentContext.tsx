import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { apiFetch } from './utils';

interface DocumentContextType {
  documents: any[];
  loading: boolean;
  refreshDocuments: () => Promise<void>;
  deleteDocument: (type: string, id: string) => Promise<void>;
  updateDocument: (type: string, id: string, updates: any) => Promise<void>;
}

const DocumentContext = createContext<DocumentContextType | undefined>(undefined);

export function DocumentProvider({ children, user }: { children: ReactNode, user: any }) {
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshDocuments = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [boeRes, archiveRes] = await Promise.all([
        apiFetch('/api/boe/documents'),
        apiFetch('/api/archive/documents')
      ]);
      
      const boeDocs = await boeRes.json();
      const archiveDocs = await archiveRes.json();

      const formattedBoe = Array.isArray(boeDocs) ? boeDocs.map((doc: any) => ({
        ...doc,
        type: 'boe',
        displayTitle: doc.title,
        displayDate: doc.date,
        displaySummary: doc.summary,
      })) : [];

      const formattedArchive = Array.isArray(archiveDocs) ? archiveDocs.map((doc: any) => ({
        ...doc,
        type: 'archive',
        displayTitle: doc.filename,
        displayDate: doc.upload_date,
        displaySummary: doc.summary,
      })) : [];

      const allDocs = [...formattedBoe, ...formattedArchive].sort((a, b) => {
        return new Date(b.displayDate).getTime() - new Date(a.displayDate).getTime();
      });

      setDocuments(allDocs);
    } catch (error) {
      console.error("Error fetching documents:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshDocuments();
  }, [user]);

  const deleteDocument = async (type: string, id: string) => {
    try {
      const res = await apiFetch(`/api/documents/${type}/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await refreshDocuments();
      } else {
        throw new Error('Error deleting document');
      }
    } catch (error) {
      console.error(error);
      throw error;
    }
  };

  const updateDocument = async (type: string, id: string, updates: any) => {
    try {
      const res = await apiFetch(`/api/documents/${type}/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      if (res.ok) {
        await refreshDocuments();
      } else {
        throw new Error('Error updating document');
      }
    } catch (error) {
      console.error(error);
      throw error;
    }
  };

  return (
    <DocumentContext.Provider value={{ documents, loading, refreshDocuments, deleteDocument, updateDocument }}>
      {children}
    </DocumentContext.Provider>
  );
}

export function useDocuments() {
  const context = useContext(DocumentContext);
  if (context === undefined) {
    throw new Error('useDocuments must be used within a DocumentProvider');
  }
  return context;
}
