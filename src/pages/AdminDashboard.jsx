import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';

export default function AdminDashboard() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [projects, setProjects] = useState([]);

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
    const slug = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;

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

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <form onSubmit={handleLogin} className="w-full max-w-sm bg-zinc-900 p-6 rounded-xl border border-zinc-800 space-y-4">
          <h1 className="text-xl font-bold">ReviewCut — Login do Editor</h1>
          <input
            type="email"
            placeholder="Seu e-mail"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full p-2.5 rounded bg-zinc-950 border border-zinc-800"
            required
          />
          <input
            type="password"
            placeholder="Senha"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full p-2.5 rounded bg-zinc-950 border border-zinc-800"
            required
          />
          <button className="w-full py-2.5 rounded bg-amber-500 text-zinc-950 font-semibold">
            Entrar
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-8">
      <header className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Meus Vídeos para Revisão</h1>
        <button onClick={() => supabase.auth.signOut()} className="text-sm text-zinc-400">
          Sair
        </button>
      </header>

      <form onSubmit={handleCreateProject} className="bg-zinc-900 p-5 rounded-xl border border-zinc-800 grid md:grid-cols-3 gap-3">
        <input
          placeholder="Título do vídeo (ex: Reels Campanha)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="p-2.5 rounded bg-zinc-950 border border-zinc-800"
          required
        />
        <input
          placeholder="Cliente"
          value={clientName}
          onChange={(e) => setClientName(e.target.value)}
          className="p-2.5 rounded bg-zinc-950 border border-zinc-800"
        />
        <input
          placeholder="Link YouTube Não Listado ou Google Drive"
          value={videoUrl}
          onChange={(e) => setVideoUrl(e.target.value)}
          className="p-2.5 rounded bg-zinc-950 border border-zinc-800"
          required
        />
        <select
          value={version}
          onChange={(e) => setVersion(e.target.value)}
          className="p-2.5 rounded bg-zinc-950 border border-zinc-800"
        >
          <option value="V1">V1</option>
          <option value="V2">V2</option>
          <option value="V3">V3</option>
          <option value="FINAL">FINAL</option>
        </select>
        <select
          value={aspectRatio}
          onChange={(e) => setAspectRatio(e.target.value)}
          className="p-2.5 rounded bg-zinc-950 border border-zinc-800"
        >
          <option value="16:9">Horizontal (16:9)</option>
          <option value="9:16">Vertical / Reels (9:16)</option>
        </select>
        <div className="flex gap-2">
          <input
            type="number"
            value={fps}
            onChange={(e) => setFps(e.target.value)}
            className="w-24 p-2.5 rounded bg-zinc-950 border border-zinc-800"
            title="FPS"
          />
          <button className="flex-1 py-2.5 rounded bg-amber-500 text-zinc-950 font-semibold">
            Criar Link
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {projects.map((p) => {
          const shareUrl = `${window.location.origin}/r/${p.share_slug}`;
          return (
            <div key={p.id} className="bg-zinc-900 p-4 rounded-xl border border-zinc-800 flex flex-wrap justify-between items-center gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 text-xs rounded bg-zinc-800 font-mono">{p.version}</span>
                  <h2 className="font-semibold">{p.title}</h2>
                  <span className={`text-xs px-2 py-0.5 rounded ${p.status === 'aprovado' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'}`}>
                    {p.status === 'aprovado' ? 'Aprovado' : 'Em revisão'}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-1">{p.client_name || 'Sem cliente'}</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => navigator.clipboard.writeText(shareUrl)}
                  className="px-3 py-1.5 text-sm rounded bg-zinc-800 hover:bg-zinc-700"
                >
                  Copiar link cliente
                </button>
                <Link
                  to={`/r/${p.share_slug}`}
                  className="px-3 py-1.5 text-sm rounded bg-amber-500 text-zinc-950 font-medium"
                >
                  Abrir revisão
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
