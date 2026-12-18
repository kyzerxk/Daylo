import { addItem, addTag, addFolder, getState } from './store.js';
import { parseQuick, toItemData } from './quickadd.js';
import { nav } from './nav.js';

/** Crée un item à partir d'un texte libre. Retourne l'item créé. */
export function createFromText(text, extra = {}, forceKind = null) {
  const p = parseQuick(text);
  if (forceKind) p.kind = forceKind;
  if ('due' in extra) {
    if (extra.due && !p.dateSet) p.due = extra.due;
    extra = { ...extra }; delete extra.due;
  }
  return createParsed(p, extra);
}

export function createParsed(p, extra = {}) {
  const data = toItemData(p, extra);
  const tags = (data._tagSpecs || []).map((t) => (typeof t === 'string' ? t : addTag(t.create).id));
  let folderId = data.folderId;
  if (data._folderCreate) folderId = addFolder(data._folderCreate).id;
  delete data._tagSpecs; delete data._folderCreate;
  const merged = { ...data, ...extra, folderId: folderId || extra.folderId || null, tags: [...new Set([...(extra.tags || []), ...tags])] };
  return addItem(p.kind, merged);
}

export function openItem(item) {
  if (!item) return;
  if (item.kind === 'note') nav.go({ page: 'note', id: item.id });
  else nav.open(item.id);
}

export function itemTitleById(id) { return getState().items[id]?.title || ''; }

/** Export Markdown d'une note */
export function noteToMarkdown(note) {
  const strip = (h) => (h || '').replace(/<br\s*\/?>(?!$)/g, '\n').replace(/<b>|<\/b>|<strong>|<\/strong>/g, '**').replace(/<i>|<\/i>|<em>|<\/em>/g, '_').replace(/<code>|<\/code>/g, '`').replace(/<s>|<\/s>|<strike>|<\/strike>/g, '~~').replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/g, '[$2]($1)').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  let n = 0;
  const lines = [`# ${note.title || 'Sans titre'}`, ''];
  for (const b of note.blocks || []) {
    if (b.type !== 'ol') n = 0;
    const t = strip(b.html);
    switch (b.type) {
      case 'h1': lines.push(`# ${t}`); break;
      case 'h2': lines.push(`## ${t}`); break;
      case 'h3': lines.push(`### ${t}`); break;
      case 'ul': lines.push(`- ${t}`); break;
      case 'ol': lines.push(`${++n}. ${t}`); break;
      case 'todo': lines.push(`- [${b.checked ? 'x' : ' '}] ${t}`); break;
      case 'quote': case 'callout': lines.push(`> ${t}`); break;
      case 'code': lines.push('```', t, '```'); break;
      case 'divider': lines.push('---'); break;
      case 'image': lines.push(`![](${b.src || ''})`); break;
      case 'item': { const it = getState().items[b.itemId]; if (it) lines.push(`- ${it.kind === 'task' ? `[${it.done ? 'x' : ' '}] ` : ''}${it.title}`); break; }
      default: lines.push(t);
    }
  }
  return lines.join('\n');
}
