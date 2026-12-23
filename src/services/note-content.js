const pending = new Map();
const MAX_CACHED_NOTES = 40;
const featureNotes = import.meta.glob('../features/**/*.html', { query: '?raw', import: 'default' });
const featureNoteByName = Object.fromEntries(Object.keys(featureNotes).map(key => [key.split('/').pop(), key]));
const featureAssets = import.meta.glob('../features/**/assets/**/*', { query: '?url', import: 'default', eager: true });
import concurrencyImage from '../features/backend/java-spring/assets/concurrency-concepts.png?url';
import mysqlTransactionsGuide from '../features/backend/sql/assets/mysql-transactions-guide.png?url';
import mysqlWriteLifecycle from '../features/backend/sql/assets/mysql-write-lifecycle.png?url';
import springTransactionPropagation from '../features/backend/sql/assets/spring-transaction-propagation.png?url';
import mysqlTransactionIsolation from '../features/backend/sql/assets/mysql-transaction-isolation.png?url';
import mysqlConcurrencyMvcc from '../features/backend/sql/assets/mysql-concurrency-mvcc.png?url';
import gitCommandsCheatSheet from '../features/backend/tooling/assets/git-commands-cheat-sheet.png?url';
const featureAliases = {
  'library/sd/notes/': 'features/system-design/notes/',
  'library/genai/notes/': 'features/genai/notes/'
};

function rewriteAssets(html, repo) {
  const assetRoot = repo === 'sd'
    ? '../features/system-design/assets/'
    : repo === 'genai'
      ? '../features/genai/assets/'
      : '../features/assets/interview/';
  return html.replace(/\b(src|href)=(['"])assets\/([^'"#?]+)([^'"]*)\2/g, (match, attribute, quote, file, suffix) => {
    const url = featureAssets[assetRoot + file] || featureAssets['../features/devops/cloud/assets/' + file];
    return url ? `${attribute}=${quote}${url}${suffix}${quote}` : match;
  });
}

// Share in-flight requests and successful responses; let failed requests retry.
export function fetchText(file) {
  if (!pending.has(file)) {
    const featureFile = Object.entries(featureAliases).reduce((value, [prefix, replacement]) => value.startsWith(prefix) ? replacement + value.slice(prefix.length) : value, file);
    const fileName = file.split('/').pop();
    const scopedKey = file.startsWith('library/sd/')
      ? Object.keys(featureNotes).find(key => key.includes('/system-design/notes/') && key.endsWith('/' + fileName))
      : file.startsWith('library/genai/')
        ? Object.keys(featureNotes).find(key => key.includes('/genai/notes/') && key.endsWith('/' + fileName))
        : null;
    const imported = featureNotes[`../${featureFile}`] || featureNotes[scopedKey] || featureNotes[featureNoteByName[fileName]];
    const request = imported ? imported() : fetch(`${import.meta.env.BASE_URL}${file}`).then(response => {
      if (!response.ok) throw new Error(`Could not load content (${response.status}).`);
      return response.text();
    }).catch(error => {
      if (pending.get(file) === request) pending.delete(file);
      throw error;
    });
    pending.set(file, request);
  }
  const response = pending.get(file);
  // Refresh access order, keeping recently viewed notes without retaining the whole library.
  pending.delete(file);
  pending.set(file, response);
  if (pending.size > MAX_CACHED_NOTES) pending.delete(pending.keys().next().value);
  return response;
}

export async function loadNoteContent(note) {
  const isStreams = note.repo === 'interview' && note.id === 'java-snippets';
  let [original, supplement, approaches] = await Promise.all([
    fetchText(note.file),
    isStreams ? fetchText('features/backend-practice/java-stream/java-streams.html') : '',
    isStreams ? import('../features/backend-practice/java-stream/stream-approaches.js') : null
  ]);
  if (note.repo === 'interview' && ['java-topics', 'spring-topics', 'solid-patterns'].includes(note.id)) {
    const doc = new DOMParser().parseFromString(original, 'text/html');
    const heading = [...doc.querySelectorAll('h2')].find(element => element.textContent.trim() === 'From My Own Work');
    if (heading) {
      if (heading.previousElementSibling?.tagName === 'HR') heading.previousElementSibling.remove();
      let current = heading;
      while (current) {
        const next = current.nextElementSibling;
        current.remove();
        if (next?.tagName === 'H2') break;
        current = next;
      }
    }
    original = doc.body.innerHTML;
  }
  original = rewriteAssets(original, note.repo);
  if (note.repo === 'aws') {
    const doc = new DOMParser().parseFromString(original, 'text/html');
    const expansion = doc.querySelector('.aws-answer-expansion');
    const answers = [...doc.querySelectorAll('.aws-qa li p')];
    const details = expansion ? [...expansion.querySelectorAll('p')] : [];
    answers.forEach((answer, index) => {
      const detail = details[index];
      if (detail) answer.innerHTML = `${answer.innerHTML} ${detail.innerHTML}`;
    });
    expansion?.remove();
    original = doc.body.innerHTML;
  }
  if (isStreams) return approaches.addStreamApproaches(original + supplement);
  if (note.repo === 'interview' && note.id === 'mysql-write-lifecycle') {
    const doc = new DOMParser().parseFromString(original, 'text/html');
    const header = doc.querySelector('.section-header');
    const first = doc.createElement('img');
    first.src = mysqlWriteLifecycle;
    first.alt = 'MySQL InnoDB database write lifecycle complete view';
    first.loading = 'lazy';
    first.decoding = 'async';
    first.style.cssText = 'display:block;width:100%;max-width:1226px;height:auto;margin:24px auto;border-radius:8px';
    const second = doc.createElement('img');
    second.src = mysqlTransactionsGuide;
    second.alt = 'MySQL InnoDB database transactions complete guide';
    second.loading = 'lazy';
    second.decoding = 'async';
    second.style.cssText = 'display:block;width:100%;max-width:1536px;height:auto;margin:24px auto;border-radius:8px';
    const third = doc.createElement('img');
    third.src = springTransactionPropagation;
    third.alt = 'Spring transactional transaction propagation guide';
    third.loading = 'lazy';
    third.decoding = 'async';
    third.style.cssText = 'display:block;width:100%;max-width:1536px;height:auto;margin:24px auto;border-radius:8px';
    const fourth = doc.createElement('img');
    fourth.src = mysqlTransactionIsolation;
    fourth.alt = 'MySQL InnoDB transaction isolation complete guide';
    fourth.loading = 'lazy';
    fourth.decoding = 'async';
    fourth.style.cssText = 'display:block;width:100%;max-width:1536px;height:auto;margin:24px auto;border-radius:8px';
    const fifth = doc.createElement('img');
    fifth.src = mysqlConcurrencyMvcc;
    fifth.alt = 'MySQL InnoDB concurrency locks MVCC isolation levels and undo logs guide';
    fifth.loading = 'lazy';
    fifth.decoding = 'async';
    fifth.style.cssText = 'display:block;width:100%;max-width:1536px;height:auto;margin:24px auto;border-radius:8px';
    header?.after(first, second, third, fourth, fifth);
    return doc.body.innerHTML;
  }
  if (note.repo === 'interview' && note.id === 'git-commands') {
    const doc = new DOMParser().parseFromString(original, 'text/html');
    const image = doc.createElement('img');
    image.src = gitCommandsCheatSheet;
    image.alt = 'Git commands complete cheat sheet';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.style.cssText = 'display:block;width:100%;max-width:1536px;height:auto;margin:0 auto 28px;border-radius:8px';
    doc.querySelector('.section-header')?.after(image);
    return doc.body.innerHTML;
  }
  if (note.repo === 'interview' && note.id === 'java-topics') {
    const doc = new DOMParser().parseFromString(original, 'text/html');
    const heading = [...doc.querySelectorAll('h3')].find(element => element.textContent.trim() === 'Multithreading');
    if (heading) {
      const imageUrl = concurrencyImage;
      const figure = doc.createElement('figure');
      figure.className = 'concurrency-reference';
      figure.innerHTML = `<a href="${imageUrl}" target="_blank" rel="noopener noreferrer" aria-label="Open concurrency concepts image at full size"><img src="${imageUrl}" alt="20 concurrency concepts: threads, synchronization, locks, deadlocks, thread pools, and concurrent data structures." loading="lazy" decoding="async" width="768" height="959" style="display:block;width:100%;max-width:768px;height:auto;margin:auto;border-radius:8px"></a>`;
      (heading.nextElementSibling?.tagName === 'P' ? heading.nextElementSibling : heading).after(figure);
    }
    return doc.body.innerHTML;
  }
  if (note.repo !== 'interview' || note.id !== 'proj-accenture') return original;

  // Keep the imported source intact while linking to the AWS learning path in DevOps.
  const doc = new DOMParser().parseFromString(original, 'text/html');
  const table = doc.querySelector('img[src$="aws-services-for-spring-boot-table.png"]')?.closest('figure');
  if (table) {
    const reference = doc.createElement('p');
    const link = doc.createElement('a');
    link.href = '#aws';
    link.textContent = 'AWS learning path → DevOps / AWS';
    reference.append(link);
    table.replaceWith(reference);
  }
  return doc.body.innerHTML;
}
