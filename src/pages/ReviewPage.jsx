import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import HybridReviewPlayer from '../components/HybridReviewPlayer';

export default function ReviewPage() {
  const { slug } = useParams();
  const [project, setProject] = useState(null);
  const [comments, setComments] = useState([]);
  const [isEditor, setIsEditor] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setIsEditor(Boolean(data.session)));
    fetchData();
  }, [slug]);

  async function fetchData() {
    setLoading(true);
    const { data: proj } = await supabase
      .from('projects')
      .select('*')
      .eq('share_slug', slug)
      .single();

    if (proj) {
      setProject(proj);
      const { data: comms } = await supabase
        .from('comments')
        .select('*')
        .eq('project_id', proj.id)
        .order('timestamp_sec', { ascending: true });
      setComments(comms || []);
    }
    setLoading(false);
  }

  async function handleAddComment(payload) {
    const { data, error } = await supabase.from('comments').insert(payload).select().single();
    if (!error && data) {
      setComments((prev) => [...prev, data].sort((a, b) => a.timestamp_sec - b.timestamp_sec));
    }
  }

  async function handleToggleResolve(commentId, nextValue) {
    if (!isEditor) return;
    await supabase.from('comments').update({ is_resolved: nextValue }).eq('id', commentId);
    setComments((prev) =>
      prev.map((c) => (c.id === commentId ? { ...c, is_resolved: nextValue } : c))
    );
  }

  async function handleDeleteComment(commentId) {
    if (!isEditor) return;
    await supabase.from('comments').delete().eq('id', commentId);
    setComments((prev) => prev.filter((c) => c.id !== commentId));
  }

  async function handleApproveProject() {
    await supabase.from('projects').update({ status: 'aprovado' }).eq('id', project.id);
    setProject((prev) => ({ ...prev, status: 'aprovado' }));
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B0D14] flex items-center justify-center text-sm text-slate-400">
        Carregando revisão...
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen bg-[#0B0D14] flex items-center justify-center text-sm text-red-400">
        Link de revisão não encontrado ou expirado.
      </div>
    );
  }

  return (
    <HybridReviewPlayer
      project={project}
      comments={comments}
      isEditor={isEditor}
      onAddComment={handleAddComment}
      onToggleResolve={handleToggleResolve}
      onDeleteComment={handleDeleteComment}
      onApproveProject={handleApproveProject}
    />
  );
}
