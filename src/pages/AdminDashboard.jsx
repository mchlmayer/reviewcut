import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Clapperboard,
  Plus,
  Copy,
  Check,
  ExternalLink,
  Trash2,
  LogOut,
  Monitor,
  Smartphone,
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';

export default function AdminDashboard() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [projects, setProjects] = useState([]);
  const [copiedId, setCopiedId] = useState(null);

  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [version, setVersion] = useState('V1');
  const [videoUrl, setVideoUrl] = useState('');
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [fps, setFps] = useState(30);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) loadProjects();
  }, [session]);

  async function loadProjects() {
    const { data } = await supabase
      .from('projects')
      .select('*')
      .order('created_at', { ascending: false });
    setProjects(data || []);
  }

  async function handleLogin(e) {
    e.preventDefault();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) alert(error.message);
  }

  async function handleCreateProject(e) {
    e.preventDefault();
    const slug = `${title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')}-${Math.random().toString(36).slice(2, 6)}`;

    const { error } = await supabase.from('projects').insert({
      title,
      client_name: clientName,
      version,
      video_url: videoUrl,
      aspect_ratio: aspectRatio,
      fps: Number(fps),
      share_slug: slug,
    });

    if (error) return alert(error.message);
    setTitle('');
    setVideoUrl('');
    loadProjects();
  }

  async function handleDeleteProject(id) {
    if (!confirm('Apagar este projeto e todos os comentários dele?')) return;
    await supabase.from('projects').delete().eq('id', id);
    loadProjects();
  }

  function copyClientLink(project) {
    const url = `${window.location.origin}/r/${project.share_slug}`;
    navigator.clipboard.writeText(url);
    setCopiedId(project.id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-[#0B0D14] text-slate-100 flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm bg-[#121520] p-7 rounded-2xl border border-slate-800/80 shadow-2xl space-y-5"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-600/30">
              <Clapperboard className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">ReviewCut</h1>
              <p className="text-xs text-slate-400">Acesso do Editor</p>
            </div>
          </div>

          <div className="space-y-3">
            <input
              type="email"
              placeholder="Seu e-mail"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#0B0D14] border border-slate-800 focus:border-indigo-500 focus:outline-none"
              required
            />
            <input
              type="password"
              placeholder="Senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#0B0D14] border border-slate-800 focus:border-indigo-500 focus:outline-none"
              required
            />
          </div>

          <button className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition">
            Entrar no Painel
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0D14] text-slate-100">
      <header className="border-b border-slate-800/80 bg-[#121520]/80 backdrop-blur px-6 py-3.5">
        <div className="max-w-5xl mx-auto flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
              <Clapperboard className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold tracking-tight text-base">ReviewCut</span>
            <span className="text-xs px-2 py-0.5 rounded-md bg-slate-800 text-slate-400">
              Painel do Editor
            </span>
          </div>
          <button
            onClick={() => supabase.auth.signOut()}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 px-3 py-1.5 rounded-lg hover:bg-slate-800/60 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6 space-y-8">
        <section className="bg-[#121520] p-6 rounded-2xl border border-slate-800/80 space-y-4">
          <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
            <Plus className="w-4 h-4 text-indigo-400" />
            Novo Vídeo para Revisão
          </h2>

          <form onSubmit={handleCreateProject} className="grid md:grid-cols-3 gap-3">
            <input
              placeholder="Título (ex: Campanha Lançamento)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="px-3.5 py-2.5 text-sm rounded-xl bg-[#0B0D14] border border-slate-800 focus:border-indigo-500 focus:outline-none"
              required
            />
            <input
              placeholder="Nome do Cliente"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className="px-3.5 py-2.5 text-sm rounded-xl bg-[#0B0D14] border border-slate-800 focus:border-indigo-500 focus:outline-none"
            />
            <input
              placeholder="Link YouTube Não Listado ou Google Drive"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              className="px-3.5 py-2.5 text-sm rounded-xl bg-[#0B0D14] border border-slate-800 focus:border-indigo-500 focus:outline-none"
              required
            />

            <select
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              className="px-3.5 py-2.5 text-sm rounded-xl bg-[#0B0D14] border border-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              <option value="V1">Versão V1</option>
              <option value="V2">Versão V2</option>
              <option value="V3">Versão V3</option>
              <option value="FINAL">FINAL</option>
            </select>

            <select
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value)}
              className="px-3.5 py-2.5 text-sm rounded-xl bg-[#0B0D14] border border-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              <option value="16:9">Horizontal (16:9)</option>
              <option value="9:16">Vertical / Reels (9:16)</option>
            </select>

            <div className="flex gap-2">
              <select
                value={fps}
                onChange={(e) => setFps(e.target.value)}
                className="w-28 px-3 py-2.5 text-sm rounded-xl bg-[#0B0D14] border border-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                <option value={24}>24 fps</option>
                <option value={30}>30 fps</option>
                <option value={60}>60 fps</option>
              </select>
              <button className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition">
                Criar Link
              </button>
            </div>
          </form>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-300">
            Vídeos Enviados ({projects.length})
          </h2>

          {projects.length === 0 && (
            <div className="bg-[#121520] border border-slate-800/80 rounded-2xl p-8 text-center text-sm text-slate-400">
              Nenhum vídeo criado ainda. Cole um link acima para gerar o link do seu cliente.
            </div>
          )}

          {projects.map((p) => {
            const clientUrl = `${window.location.origin}/r/${p.share_slug}`;
            return (
              <div
                key={p.id}
                className="bg-[#121520] p-4 rounded-2xl border border-slate-800/80 flex flex-wrap justify-between items-center gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="px-2 py-0.5 text-xs rounded-md bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 font-mono font-semibold">
                      {p.version}
                    </span>
                    <h3 className="font-semibold text-slate-100">{p.title}</h3>
                    <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                      {p.aspect_ratio === '9:16' ? (
                        <Smartphone className="w-3.5 h-3.5" />
                      ) : (
                        <Monitor className="w-3.5 h-3.5" />
                      )}
                      {p.aspect_ratio} · {p.fps}fps
                    </span>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full ${
                        p.status === 'aprovado'
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      {p.status === 'aprovado' ? 'Aprovado' : 'Em revisão'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Cliente: <strong className="text-slate-300">{p.client_name || 'Não informado'}</strong> ·{' '}
                    <span className="font-mono text-slate-500">{clientUrl}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => copyClientLink(p)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
                  >
                    {copiedId === p.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        Link copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copiar link cliente
                      </>
                    )}
                  </button>

                  <Link
                    to={`/r/${p.share_slug}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Abrir player
                  </Link>

                  <button
                    onClick={() => handleDeleteProject(p.id)}
                    title="Apagar projeto"
                    className="p-2 rounded-xl text-slate-500 hover:text-red-400 hover:bg-slate-800/70 transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      </main>
    </div>
  );
}
