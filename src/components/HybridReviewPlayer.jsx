import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Clapperboard,
  Play,
  Pause,
  Pencil,
  Send,
  CheckCircle2,
  Trash2,
  Download,
  FileCode,
  Eraser,
  ArrowLeft,
} from 'lucide-react';
import {
  formatTimecodeMs,
  parseVideoUrl,
  exportCommentsToCSV,
  exportPremiereXML,
} from '../utils/videoUtils';

const DRIVE_API_KEY = import.meta.env.VITE_GOOGLE_DRIVE_API_KEY;

function formatSMPTE(totalSeconds, fps = 30) {
  const safe = Math.max(0, Number(totalSeconds) || 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const frames = Math.floor((safe - Math.floor(safe)) * fps);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(
    frames
  ).padStart(2, '0')}`;
}

function getInitials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() || '')
    .join('');
}

export default function HybridReviewPlayer({
  project,
  comments,
  isEditor,
  onAddComment,
  onToggleResolve,
  onDeleteComment,
  onApproveProject,
}) {
  const { provider, id: videoId } = parseVideoUrl(project.video_url);
  const fps = project.fps || 30;

  const ytRef = useRef(null);
  const driveRef = useRef(null);
  const canvasRef = useRef(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);

  const [author, setAuthor] = useState(() => localStorage.getItem('review_author') || '');
  const [draft, setDraft] = useState('');
  const [lockedTime, setLockedTime] = useState(null);
  const [filterTab, setFilterTab] = useState('all'); // all | pending | resolved

  // Estados de rabisco na tela
  const [isDrawingMode, setIsDrawingMode] = useState(false);
  const [strokes, setStrokes] = useState([]);
  const [activeDrawing, setActiveDrawing] = useState(null);
  const isPointerDown = useRef(false);

  useEffect(() => {
    if (provider !== 'youtube' || !videoId) return;

    const init = () => {
      ytRef.current = new window.YT.Player('yt-player-box', {
        videoId,
        playerVars: { rel: 0, modestbranding: 1, playsinline: 1 },
        events: {
          onReady: (e) => setDuration(e.target.getDuration() || 0),
          onStateChange: (e) => setIsPlaying(e.data === window.YT.PlayerState.PLAYING),
        },
      });
    };

    if (window.YT?.Player) {
      init();
    } else {
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      document.body.appendChild(s);
      window.onYouTubeIframeAPIReady = init;
    }

    return () => ytRef.current?.destroy?.();
  }, [provider, videoId]);

  useEffect(() => {
    const id = setInterval(() => {
      if (provider === 'youtube' && ytRef.current?.getCurrentTime) {
        setCurrentTime(ytRef.current.getCurrentTime());
        if (!duration) setDuration(ytRef.current.getDuration() || 0);
      } else if (provider === 'drive' && driveRef.current) {
        setCurrentTime(driveRef.current.currentTime);
      }
    }, 50);
    return () => clearInterval(id);
  }, [provider, duration]);

  // Renderiza rabiscos no canvas (tanto enquanto desenha quanto ao clicar num comentário)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const listToDraw = isDrawingMode ? strokes : activeDrawing || [];
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    listToDraw.forEach((stroke) => {
      if (stroke.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(stroke[0].x * canvas.width, stroke[0].y * canvas.height);
      for (let i = 1; i < stroke.length; i++) {
        ctx.lineTo(stroke[i].x * canvas.width, stroke[i].y * canvas.height);
      }
      ctx.stroke();
    });
  }, [strokes, activeDrawing, isDrawingMode]);

  const pause = () => {
    if (provider === 'youtube') ytRef.current?.pauseVideo();
    if (provider === 'drive') driveRef.current?.pause();
    setIsPlaying(false);
  };

  const togglePlay = () => {
    setActiveDrawing(null);
    if (provider === 'youtube') {
      isPlaying ? ytRef.current?.pauseVideo() : ytRef.current?.playVideo();
    } else if (driveRef.current) {
      isPlaying ? driveRef.current.pause() : driveRef.current.play();
    }
  };

  const seekTo = (sec) => {
    const target = Math.max(0, Math.min(sec, duration || sec));
    if (provider === 'youtube') ytRef.current?.seekTo(target, true);
    if (provider === 'drive' && driveRef.current) driveRef.current.currentTime = target;
    setCurrentTime(target);
  };

  const stepFrame = (dir) => {
    pause();
    setActiveDrawing(null);
    seekTo(currentTime + dir * (1 / fps));
  };

  const changeRate = (rate) => {
    setPlaybackRate(rate);
    if (provider === 'youtube') ytRef.current?.setPlaybackRate?.(rate);
    if (provider === 'drive' && driveRef.current) driveRef.current.playbackRate = rate;
  };

  const toggleDrawing = () => {
    if (!isDrawingMode) {
      pause();
      if (lockedTime === null) setLockedTime(currentTime);
      setActiveDrawing(null);
      setIsDrawingMode(true);
    } else {
      setIsDrawingMode(false);
    }
  };

  const getNormPoint = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  };

  const handlePointerDown = (e) => {
    if (!isDrawingMode) return;
    isPointerDown.current = true;
    const pt = getNormPoint(e);
    setStrokes((prev) => [...prev, [pt]]);
  };

  const handlePointerMove = (e) => {
    if (!isDrawingMode || !isPointerDown.current) return;
    const pt = getNormPoint(e);
    setStrokes((prev) => {
      const copy = [...prev];
      copy[copy.length - 1] = [...copy[copy.length - 1], pt];
      return copy;
    });
  };

  const handlePointerUp = () => {
    isPointerDown.current = false;
  };

  const handleTyping = (val) => {
    if (draft === '' && val.length > 0) {
      pause();
      if (lockedTime === null) setLockedTime(currentTime);
    }
    if (val === '' && strokes.length === 0) {
      setLockedTime(null);
    }
    setDraft(val);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!draft.trim() || !author.trim()) return;
    localStorage.setItem('review_author', author.trim());

    await onAddComment({
      project_id: project.id,
      author_name: author.trim(),
      timestamp_sec: Number((lockedTime ?? currentTime).toFixed(3)),
      content: draft.trim(),
      drawing_data: strokes.length > 0 ? strokes : null,
    });

    setDraft('');
    setLockedTime(null);
    setStrokes([]);
    setIsDrawingMode(false);
  };

  const pendingCount = comments.filter((c) => !c.is_resolved).length;
  const filteredComments = comments.filter((c) => {
    if (filterTab === 'pending') return !c.is_resolved;
    if (filterTab === 'resolved') return c.is_resolved;
    return true;
  });

  const driveSrc =
    provider === 'drive'
      ? `https://www.googleapis.com/drive/v3/files/${videoId}?alt=media&key=${DRIVE_API_KEY}`
      : '';

  return (
    <div className="min-h-screen bg-[#0B0D14] text-slate-100 flex flex-col">
      {/* Cabeçalho estilo Frame.io */}
      <header className="px-5 py-3 border-b border-slate-800/80 bg-[#121520] flex flex-wrap justify-between items-center gap-3">
        <div className="flex items-center gap-3">
          {isEditor && (
            <Link
              to="/admin"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              title="Voltar ao painel"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
          )}
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center">
              <Clapperboard className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-sm tracking-tight">ReviewCut</span>
          </div>

          <span className="text-slate-600">|</span>
          <h1 className="font-semibold text-sm text-slate-100">{project.title}</h1>
          <span className="px-2 py-0.5 text-xs rounded-md bg-slate-800 text-slate-300">
            {provider === 'youtube' ? 'YouTube' : 'Google Drive'}
          </span>
          <span className="px-2 py-0.5 text-xs rounded-md bg-indigo-600 text-white font-mono font-semibold">
            {project.version}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs px-2.5 py-1 rounded-lg bg-[#0B0D14] border border-slate-800 text-slate-400 font-mono">
            {fps} fps · {project.aspect_ratio}
          </span>

          {project.status === 'aprovado' ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Vídeo Aprovado
            </span>
          ) : (
            <button
              onClick={onApproveProject}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-[#1A1E2E] hover:bg-emerald-500/20 text-amber-300 hover:text-emerald-300 border border-amber-500/30 hover:border-emerald-500/40 transition"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Aprovar Vídeo
            </button>
          )}
        </div>
      </header>

      {/* Área principal */}
      <div className="flex-1 grid lg:grid-cols-12">
        {/* Coluna Player + Timeline + Comentário */}
        <main className="lg:col-span-8 xl:col-span-9 p-5 flex flex-col justify-between gap-4">
          {/* Palco do Vídeo */}
          <div className="flex-1 flex items-center justify-center bg-black rounded-2xl border border-slate-800/80 overflow-hidden relative min-h-[340px]">
            <div
              className={`relative ${
                project.aspect_ratio === '9:16'
                  ? 'h-[62vh] aspect-[9/16]'
                  : 'w-full max-w-4xl aspect-video'
              }`}
            >
              {provider === 'youtube' && <div id="yt-player-box" className="w-full h-full" />}
              {provider === 'drive' && (
                <video
                  ref={driveRef}
                  src={driveSrc}
                  controls
                  controlsList="nodownload"
                  onContextMenu={(e) => e.preventDefault()}
                  onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  className="w-full h-full object-contain"
                />
              )}

              {/* Camada de rabisco sobre o vídeo */}
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                className={`absolute inset-0 w-full h-full ${
                  isDrawingMode ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'
                }`}
              />

              {isDrawingMode && (
                <div className="absolute top-3 left-3 flex items-center gap-2 bg-[#121520]/90 backdrop-blur px-3 py-1.5 rounded-xl border border-amber-500/40 text-xs">
                  <span className="text-amber-300 font-medium">
                    Arraste sobre o vídeo para marcar o erro
                  </span>
                  <button
                    type="button"
                    onClick={() => setStrokes([])}
                    className="inline-flex items-center gap-1 text-slate-300 hover:text-white ml-2"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    Limpar
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Barra de Pinos + Controles */}
          <div className="space-y-3">
            <div
              className="relative h-3 bg-[#1A1E2E] rounded-full cursor-pointer group"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                seekTo(((e.clientX - r.left) / r.width) * duration);
              }}
            >
              {duration > 0 && (
                <div
                  style={{ width: `${Math.min(100, (currentTime / duration) * 100)}%` }}
                  className="h-full bg-indigo-500 rounded-full"
                />
              )}
              {duration > 0 &&
                comments.map((c) => (
                  <button
                    key={c.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      seekTo(c.timestamp_sec);
                      pause();
                      setActiveDrawing(c.drawing_data || null);
                    }}
                    title={`${formatTimecodeMs(c.timestamp_sec)} — ${c.content}`}
                    style={{ left: `${(c.timestamp_sec / duration) * 100}%` }}
                    className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full border-2 border-[#0B0D14] transition-transform hover:scale-125 ${
                      c.is_resolved ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                ))}
            </div>

            <div className="flex flex-wrap justify-between items-center gap-3">
              <div className="flex items-center gap-2">
                <button
                  onClick={togglePlay}
                  className="w-9 h-9 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center transition"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </button>

                <div className="flex items-center bg-[#121520] border border-slate-800 rounded-xl overflow-hidden text-xs font-mono">
                  <button
                    onClick={() => stepFrame(-1)}
                    className="px-2.5 py-2 hover:bg-slate-800 text-slate-300 transition"
                  >
                    -1f
                  </button>
                  <button
                    onClick={() => stepFrame(1)}
                    className="px-2.5 py-2 hover:bg-slate-800 text-slate-300 border-l border-slate-800 transition"
                  >
                    +1f
                  </button>
                </div>

                <select
                  value={playbackRate}
                  onChange={(e) => changeRate(Number(e.target.value))}
                  className="px-2.5 py-2 text-xs rounded-xl bg-[#121520] border border-slate-800 text-slate-300 font-mono"
                >
                  <option value={0.5}>0.5x</option>
                  <option value={1}>1x</option>
                  <option value={1.25}>1.25x</option>
                  <option value={1.5}>1.5x</option>
                  <option value={2}>2x</option>
                </select>
              </div>

              <div className="flex items-center gap-2 bg-[#121520] px-3 py-1.5 rounded-xl border border-slate-800 font-mono text-xs">
                <span className="text-amber-400 font-semibold">{formatTimecodeMs(currentTime)}</span>
                <span className="text-slate-600">/</span>
                <span className="text-slate-400">{formatTimecodeMs(duration)}</span>
                <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                  {formatSMPTE(currentTime, fps)}
                </span>
              </div>
            </div>

            {/* Caixa de Comentário */}
            <form
              onSubmit={handleSubmit}
              className="bg-[#121520] p-3.5 rounded-2xl border border-slate-800/80 space-y-2.5"
            >
              <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0B0D14] border border-slate-800 font-mono text-amber-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                    Marcando em {formatTimecodeMs(lockedTime ?? currentTime)}
                  </span>

                  <button
                    type="button"
                    onClick={toggleDrawing}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition ${
                      isDrawingMode || strokes.length > 0
                        ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                        : 'bg-[#0B0D14] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <Pencil className="w-3 h-3" />
                    {isDrawingMode ? 'Concluir rabisco' : 'Rabiscar frame'}
                    {strokes.length > 0 && ` (${strokes.length})`}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-slate-400">Nome:</span>
                  <input
                    placeholder="Seu nome"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    className="w-40 px-2.5 py-1 rounded-lg bg-[#0B0D14] border border-slate-800 text-slate-200 focus:border-indigo-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  placeholder="Digite sua alteração... (ao digitar, o vídeo pausa e trava o milésimo exato)"
                  value={draft}
                  onChange={(e) => handleTyping(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 text-sm rounded-xl bg-[#0B0D14] border border-slate-800 focus:border-indigo-500 focus:outline-none"
                  required
                />
                <button className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition">
                  <Send className="w-3.5 h-3.5" />
                  Comentar
                </button>
              </div>
            </form>
          </div>
        </main>

        {/* Barra lateral de Alterações */}
        <aside className="lg:col-span-4 xl:col-span-3 border-t lg:border-t-0 lg:border-l border-slate-800/80 bg-[#121520] flex flex-col justify-between">
          <div className="p-4 space-y-3 overflow-y-auto flex-1">
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                <h2 className="font-semibold text-sm text-slate-200">
                  Alterações · {project.version}
                </h2>
                <span className="px-2 py-0.5 text-xs rounded-full bg-slate-800 text-slate-300">
                  {comments.length}
                </span>
              </div>
              <span className="text-xs text-amber-400 font-medium">
                {pendingCount} {pendingCount === 1 ? 'pendente' : 'pendentes'}
              </span>
            </div>

            {/* Abas Todos / Pendentes / Resolvidos */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0B0D14] border border-slate-800/80 text-xs">
              {[
                { key: 'all', label: 'Todos' },
                { key: 'pending', label: 'Pendentes' },
                { key: 'resolved', label: 'Resolvidos' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setFilterTab(tab.key)}
                  className={`py-1.5 rounded-lg font-medium transition ${
                    filterTab === tab.key
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {filteredComments.length === 0 && (
              <p className="text-xs text-slate-500 text-center py-8">
                Nenhum comentário nesta aba.
              </p>
            )}

            <div className="space-y-2.5">
              {filteredComments.map((c) => (
                <div
                  key={c.id}
                  onClick={() => {
                    seekTo(c.timestamp_sec);
                    pause();
                    setIsDrawingMode(false);
                    setActiveDrawing(c.drawing_data || null);
                  }}
                  className={`p-3.5 rounded-xl border cursor-pointer transition ${
                    c.is_resolved
                      ? 'bg-[#0B0D14]/60 border-slate-800/60 opacity-60'
                      : 'bg-[#0B0D14] border-slate-800 hover:border-indigo-500/50'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-indigo-600/20 border border-indigo-500/30 text-indigo-300 text-xs font-bold flex items-center justify-center shrink-0">
                        {getInitials(c.author_name)}
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-200">{c.author_name}</p>
                        <div className="flex items-center gap-1.5 font-mono text-[11px] mt-0.5">
                          <span className="text-amber-400 font-semibold">
                            {formatTimecodeMs(c.timestamp_sec)}
                          </span>
                          <span className="text-slate-500">
                            {formatSMPTE(c.timestamp_sec, fps)}
                          </span>
                          {c.drawing_data && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 font-sans text-[10px]">
                              <Pencil className="w-2.5 h-2.5" />
                              Frame
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {isEditor && (
                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => onToggleResolve(c.id, !c.is_resolved)}
                          title={c.is_resolved ? 'Reabrir alteração' : 'Marcar como concluída'}
                          className={`p-1 rounded-lg transition ${
                            c.is_resolved
                              ? 'text-emerald-400 bg-emerald-500/15'
                              : 'text-slate-500 hover:text-emerald-400'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onDeleteComment(c.id)}
                          title="Excluir comentário"
                          className="p-1 rounded-lg text-slate-500 hover:text-red-400 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-slate-300 mt-2.5 leading-relaxed">{c.content}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Rodapé de exportação para o editor */}
          {isEditor && (
            <div className="p-4 border-t border-slate-800/80 bg-[#0F121C] space-y-2">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>Exportar marcadores ({project.version}):</span>
                <span className="font-mono">{fps} fps</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => exportCommentsToCSV(comments, project.title)}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  Exportar CSV
                </button>
                <button
                  onClick={() => exportPremiereXML(comments, project.title, fps)}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition"
                >
                  <FileCode className="w-3.5 h-3.5" />
                  XML (Premiere)
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
