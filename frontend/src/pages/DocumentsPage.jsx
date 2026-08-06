import React, { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { Upload, FileText, Trash2, Download } from 'lucide-react';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

const CATS = ['notice','audit','invoice','receipt','other'];
const CAT_LABELS = { notice:'Notice', audit:'Audit Report', invoice:'Invoice', receipt:'Receipt', other:'Other' };
const CAT_COLORS = { notice:'bg-blue-50 text-blue-700', audit:'bg-pink-50 text-pink-700', invoice:'bg-amber-50 text-amber-700', receipt:'bg-green-50 text-green-700', other:'bg-gray-100 text-gray-600' };

export default function DocumentsPage() {
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const [filter, setFilter] = useState('all');
  const [showUpload, setShowUpload] = useState(false);
  const [uploadForm, setUploadForm] = useState({ name: '', category: 'notice', month: '', year: '' });
  const [file, setFile] = useState(null);
  const fileRef = useRef();

  const { data: docs, isLoading } = useQuery(
    ['documents', filter],
    () => api.get(`/documents${filter !== 'all' ? `?category=${filter}` : ''}`).then(r => r.data)
  );

  const uploadMutation = useMutation(
    async () => {
      if (!file) throw new Error('Select a file');
      const fd = new FormData();
      fd.append('file', file);
      Object.entries(uploadForm).forEach(([k,v]) => v && fd.append(k, v));
      return api.post('/documents', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    },
    {
      onSuccess: () => { qc.invalidateQueries('documents'); toast.success('Document uploaded!'); setShowUpload(false); setFile(null); setUploadForm({ name:'', category:'notice', month:'', year:'' }); },
      onError: err => toast.error(err.response?.data?.error || err.message || 'Upload failed'),
    }
  );

  const deleteMutation = useMutation(
    id => api.delete(`/documents/${id}`),
    { onSuccess: () => { qc.invalidateQueries('documents'); toast.success('Deleted'); } }
  );

  const formatSize = bytes => {
    if (!bytes) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024*1024) return `${(bytes/1024).toFixed(0)} KB`;
    return `${(bytes/1024/1024).toFixed(1)} MB`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Document Vault</h1>
          <p className="text-sm text-gray-400 mt-0.5">Building notices, audit reports, and shared files</p>
        </div>
        {isAdmin && (
          <button className="btn btn-primary text-sm" onClick={() => setShowUpload(true)}>
            <Upload size={14} /> Upload Document
          </button>
        )}
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 p-1 bg-gray-100 rounded-xl w-fit">
        {['all', ...CATS].map(c => (
          <button key={c} onClick={() => setFilter(c)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${filter === c ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
            {c === 'all' ? 'All' : CAT_LABELS[c]}
          </button>
        ))}
      </div>

      {/* Documents grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[...Array(4)].map((_,i) => <div key={i} className="h-20 bg-gray-100 rounded-2xl animate-pulse" />)}
        </div>
      ) : !docs?.length ? (
        <div className="card p-12 text-center">
          <FileText size={40} className="mx-auto text-gray-200 mb-3" />
          <p className="text-gray-400 text-sm">No documents uploaded yet</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {docs.map(doc => (
            <div key={doc.id} className="card p-4 flex items-center gap-3 group hover:shadow-md transition-shadow">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${CAT_COLORS[doc.category] || 'bg-gray-100 text-gray-500'}`}>
                <FileText size={18} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-gray-800 truncate">{doc.name}</div>
                <div className="text-xs text-gray-400 mt-0.5">
                  {CAT_LABELS[doc.category]} · {formatSize(doc.file_size)} · {new Date(doc.created_at).toLocaleDateString('en-IN')}
                  {doc.uploaded_by_name && ` · ${doc.uploaded_by_name}`}
                </div>
              </div>
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                <a href={doc.file_path} download className="btn btn-ghost p-2"><Download size={14} /></a>
                {isAdmin && (
                  <button onClick={() => deleteMutation.mutate(doc.id)} className="btn btn-ghost p-2 text-red-400 hover:text-red-600">
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upload modal */}
      {showUpload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6">
            <h2 className="font-bold text-gray-900 text-lg mb-4">Upload Document</h2>
            <div className="space-y-4">
              <div><label className="label">Document Name</label><input className="input" required placeholder="e.g. AGM Notice July 2025" value={uploadForm.name} onChange={e => setUploadForm(p=>({...p,name:e.target.value}))} /></div>
              <div><label className="label">Category</label>
                <select className="input" value={uploadForm.category} onChange={e => setUploadForm(p=>({...p,category:e.target.value}))}>
                  {CATS.map(c => <option key={c} value={c}>{CAT_LABELS[c]}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label">Month (optional)</label><input className="input" type="number" min="1" max="12" placeholder="6" value={uploadForm.month} onChange={e => setUploadForm(p=>({...p,month:e.target.value}))} /></div>
                <div><label className="label">Year (optional)</label><input className="input" type="number" min="2020" placeholder="2025" value={uploadForm.year} onChange={e => setUploadForm(p=>({...p,year:e.target.value}))} /></div>
              </div>
              <div>
                <label className="label">File (PDF, image, doc — max 10MB)</label>
                <div
                  onClick={() => fileRef.current?.click()}
                  className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${file ? 'border-brand-400 bg-brand-50' : 'border-gray-200 hover:border-gray-300'}`}
                >
                  <Upload size={20} className={`mx-auto mb-2 ${file ? 'text-brand-600' : 'text-gray-300'}`} />
                  <p className="text-sm text-gray-500">{file ? file.name : 'Click to select file'}</p>
                </div>
                <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.xlsx,.docx" className="hidden" onChange={e => setFile(e.target.files[0])} />
              </div>
              <div className="flex gap-3 pt-2">
                <button className="btn btn-secondary flex-1 justify-center" onClick={() => setShowUpload(false)}>Cancel</button>
                <button className="btn btn-primary flex-1 justify-center" disabled={uploadMutation.isLoading || !file || !uploadForm.name}
                  onClick={() => uploadMutation.mutate()}>
                  {uploadMutation.isLoading ? 'Uploading…' : 'Upload'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
