import { useEffect, useRef, useState } from 'react';
import {
  formatTimecodeMs,
  parseVideoUrl,
  exportCommentsToCSV,
  exportPremiereXML,
} from '../utils/videoUtils';

const DRIVE_API_KEY = import.meta.env.VITE_GOOGLE_DRIVE_API_KEY;

export default function HybridReviewPlayer({
  project,
  comments,
  isEditor,
  onAddComment,
  onToggleResolve,
  onApproveProject,
}) {
  const { provider, id: videoId } = parseVideoUrl(project.video_url);
  const fps = project.fps || 30;

  const ytRef = useRef(null);
  const driveRef = useRef(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const [author, setAuthor] = useState(() => localStorage.getItem('review_author') || '');
  const [draft, setDraft] = useState('');
  const [lockedTime, setLockedTime] = useState(null);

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

  const pause = () => {
    if (provider === 'youtube') ytRef.current?.pauseVideo();
    if (provider === 'drive') driveRef.current?.pause();
    setIsPlaying(false);
  };

  const togglePlay = () => {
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
    seekTo(currentTime + dir * (1 / fps));
  };

  const handleTyping = (val) => {
    if (draft === '' && val.length > 0) {
      pause();
      setLockedTime(currentTime);
    }
    if (val === '') setLockedTime(null);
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
    });

    setDraft('');
    setLockedTime(null);
  };

  const driveSrc =
    provider === 'drive'
      ? `https://www.googleapis.com/drive/v3/files/${videoId}?alt=media&key=${DRIVE_API_KEY}`
      : '';

  return (
    <div className="min-h-screen flex flex-col">
      <header className="px-6 py-3 border-b border-zinc-800 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <span className="px-2 py-0.5 text-xs rounded bg-zinc-800 font-mono">{project.version}</span>
          <h1 className="font-semibold">{project.title}</h1>
        </div>
        {isEditor && (
          <div className="flex gap-2">
            <button
              onClick={() => exportCommentsToCSV(comments, project.title)}
              className="px-3 py-1.5 text-xs rounded bg-zinc-800 hover:bg-zinc-700"
            >
              Exportar CSV
            </button>
            <button
              onClick={() => exportPremiereXML(comments, project.title, fps)}
              className="px-3 py-1.5 text-xs rounded bg-zinc-800 hover:bg-zinc-700"
            >
              XML Premiere
            </button>
            {project.status !== 'aprovado' && (
              <button
                onClick={onApproveProject}
                className="px-3 py-1.5 text-xs rounded bg-emerald-500 text-zinc-950 font-semibold"
              >
                Marcar Aprovado
              </button>
            )}
          </div>
        )}
      </header>

      <div className="flex-1 grid lg:grid-cols-3">
        <main className="lg:col-span-2 p-6 flex flex-col justify-between">
          <div className="flex-1 flex items-center justify-center bg-black rounded-xl overflow-hidden">
            <div
              className={
                project.aspect_ratio === '9:16'
                  ? 'h-[65vh] aspect-[9/16]'
                  : 'w-full aspect-video'
              }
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
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {/* Barra de pinos */}
            <div
              className="relative h-4 bg-zinc-900 rounded cursor-pointer"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                seekTo(((e.clientX - r.left) / r.width) * duration);
              }}
            >
              {duration > 0 &&
                comments.map((c) => (
                  <button
                    key={c.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      seekTo(c.timestamp_sec);
                      pause();
                    }}
                    title={`${formatTimecodeMs(c.timestamp_sec)} — ${c.content}`}
                    style={{ left: `${(c.timestamp_sec / duration) * 100}%` }}
                    className={`absolute top-0.5 w-2.5 h-3 -translate-x-1/2 rounded-sm ${
                      c.is_resolved ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                ))}
            </div>

            {/* Controles frame a frame */}
            <div className="flex items-center gap-3">
              <button onClick={togglePlay} className="px-3 py-1 rounded bg-zinc-800 text-sm">
                {isPlaying ? 'Pausar' : 'Play'}
              </button>
              <button onClick={() => stepFrame(-1)} className="px-2.5 py-1 rounded bg-zinc-800 text-xs">
                -1f
              </button>
              <button onClick={() => stepFrame(1)} className="px-2.5 py-1 rounded bg-zinc-800 text-xs">
                +1f
              </button>
              <span className="font-mono text-amber-400">{formatTimecodeMs(currentTime)}</span>
            </div>

            {/* Caixa de comentário */}
            <form onSubmit={handleSubmit} className="bg-zinc-900 p-3 rounded-xl border border-zinc-800 space-y-2">
              <div className="flex gap-2">
                <input
                  placeholder="Seu nome"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  className="w-44 p-2 text-sm rounded bg-zinc-950 border border-zinc-800"
                  required
                />
                <input
                  placeholder="Digite a alteração (pausa neste milésimo automaticamente)..."
                  value={draft}
                  onChange={(e) => handleTyping(e.target.value)}
                  className="flex-1 p-2 text-sm rounded bg-zinc-950 border border-zinc-800"
                  required
                />
                <button className="px-4 py-2 text-sm rounded bg-amber-500 text-zinc-950 font-semibold">
                  Enviar ({formatTimecodeMs(lockedTime ?? currentTime)})
                </button>
              </div>
            </form>
          </div>
        </main>

        {/* Lista de comentários */}
        <aside className="border-l border-zinc-800 p-4 overflow-y-auto space-y-3">
          <h2 className="font-semibold text-sm text-zinc-300">
            Alterações ({comments.length})
          </h2>
          {comments.map((c) => (
            <div
              key={c.id}
              onClick={() => {
                seekTo(c.timestamp_sec);
                pause();
              }}
              className={`p-3 rounded-lg border cursor-pointer ${
                c.is_resolved
                  ? 'bg-zinc-900/40 border-zinc-800/60 opacity-60'
                  : 'bg-zinc-900 border-zinc-800 hover:border-amber-500/50'
              }`}
            >
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold">{c.author_name}</span>
                <span className="font-mono text-amber-400">{formatTimecodeMs(c.timestamp_sec)}</span>
              </div>
              <p className="text-sm mt-1.5 text-zinc-200">{c.content}</p>
              {isEditor && (
                <label
                  onClick={(e) => e.stopPropagation()}
                  className="mt-2 inline-flex items-center gap-1.5 text-xs text-zinc-400"
                >
                  <input
                    type="checkbox"
                    checked={c.is_resolved}
                    onChange={(e) => onToggleResolve(c.id, e.target.checked)}
                  />
                  Alteração feita
                </label>
              )}
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}
