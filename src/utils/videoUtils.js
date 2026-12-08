export function parseVideoUrl(url) {
  if (!url) return { provider: null, id: null };

  const ytRegex =
    /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
  const ytMatch = url.match(ytRegex);
  if (ytMatch) return { provider: 'youtube', id: ytMatch[1] };

  const driveRegex = /(?:drive\.google\.com\/(?:file\/d\/|open\?id=))([a-zA-Z0-9_-]+)/;
  const driveMatch = url.match(driveRegex);
  if (driveMatch) return { provider: 'drive', id: driveMatch[1] };

  return { provider: null, id: null };
}

export function formatTimecodeMs(totalSeconds) {
  const safe = Math.max(0, Number(totalSeconds) || 0);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.floor((safe - Math.floor(safe)) * 1000);

  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  const mmm = String(ms).padStart(3, '0');

  return hours > 0 ? `${String(hours).padStart(2, '0')}:${mm}:${ss}.${mmm}` : `${mm}:${ss}.${mmm}`;
}

export function exportCommentsToCSV(comments, projectTitle = 'revisao') {
  const header = 'Timecode,Segundos,Autor,Comentario,Status\n';
  const rows = comments
    .map((c) => {
      const tc = formatTimecodeMs(c.timestamp_sec);
      const safeContent = `"${c.content.replace(/"/g, '""')}"`;
      const status = c.is_resolved ? 'Feito' : 'Pendente';
      return `${tc},${Number(c.timestamp_sec).toFixed(3)},"${c.author_name}",${safeContent},${status}`;
    })
    .join('\n');

  downloadFile(header + rows, `${slugify(projectTitle)}-alteracoes.csv`, 'text/csv;charset=utf-8;');
}

export function exportPremiereXML(comments, projectTitle = 'revisao', fps = 30) {
  const markersXml = comments
    .map((c) => {
      const frame = Math.round(Number(c.timestamp_sec) * fps);
      const escaped = c.content
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      return `    <marker>
      <comment>${escaped}</comment>
      <name>${c.author_name} (${formatTimecodeMs(c.timestamp_sec)})</name>
      <in>${frame}</in>
      <out>-1</out>
    </marker>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xmeml>
<xmeml version="4">
  <sequence>
    <name>${projectTitle}</name>
    <rate><timebase>${fps}</timebase><ntsc>FALSE</ntsc></rate>
${markersXml}
  </sequence>
</xmeml>`;

  downloadFile(xml, `${slugify(projectTitle)}-premiere-markers.xml`, 'application/xml');
}

function slugify(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function downloadFile(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
}
