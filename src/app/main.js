import '../styles/styles.css';
import '../styles/navigation.css';
import '../styles/modern.css';
import catalog from '../data/catalog.json';
import { fetchText, loadNoteContent } from '../services/note-content.js';
import { featureCatalog } from '../features/feature-catalog.js';
import readerStyles from '../styles/reader.css?inline';
import awsStyles from '../features/aws/aws-notes.css?inline';
import interviewLibraryStyles from '../features/assets/interview/style.css?inline';
import systemDesignStyles from '../features/system-design/assets/style.css?inline';
import genaiStyles from '../features/genai/assets/style.css?inline';
import { systemDesignNavigation } from '../features/system-design/navigation.js';
import { genaiNavigation } from '../features/genai/navigation.js';

let supabase = null;
let supabaseLoad;
async function loadSupabase() {
  if (supabase) return supabase;
  supabaseLoad ??= import('../services/supabase.js').then(module => {
    supabase = module.supabase;
    if (supabase) supabase.auth.onAuthStateChange((_event, session) => updateProfileControl(session));
    return supabase;
  });
  return supabaseLoad;
}

const tabs = ['Home', 'Backend Notes', 'Backend Practice', 'DevOps', 'Web', 'SD', 'GenAI'];
const slugs = ['home', 'backend', 'practice', 'devops', 'web', 'sd', 'genai'];
const groups = {
  backend: [['Java & Spring', featureCatalog.backend['java-spring']], ['Tooling', featureCatalog.backend.tooling]],
  practice: [['Java Interview Questions', ['java-interview-questions']], ['Reidy Tasks', ['@tasks']], ['Java Backend Tasks', ['@workspace']], ['Java Core Tasks', ['java-snippets']], ['SQL', ['sql-snippets']], ['Java & Spring Practice MCQs', ['@debugging']]],
  devops: [['Commands', featureCatalog.devops.commands], ['Infrastructure', featureCatalog.devops.infrastructure], ['Cloud', featureCatalog.devops.cloud]],
  web: [['Fundamentals', featureCatalog.web.fundamentals], ['Frameworks', ['react', '@react-tasks', ...featureCatalog.web.frameworks.filter(id => id !== 'react')]]],
  home: [['Getting started', ['@overview', ...featureCatalog.home['getting-started'].filter(id => id !== 'home')]], ['Project write-ups', featureCatalog.home['project-writeups']], ['Project stories & questions', featureCatalog.home['project-stories']]]
};
const names = { '@overview': 'Overview', '@tasks': 'Reidy Tasks', '@workspace': 'Java Backend Tasks', '@debugging': 'Java & Spring Practice MCQs', '@react-tasks': 'React Coding Tasks', 'java-interview-questions': 'Java Interview Questions', 'java-snippets': 'Java Core Tasks', 'sql-snippets': 'SQL' };
const labels = { backend: 'Java, Spring Boot & design principles', practice: 'Build skills through project work', devops: 'Commands, containers & cloud', web: 'Frontend fundamentals & frameworks', sd: 'Architecture & distributed systems', genai: 'Models, retrieval & AI applications' };
const escape = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const initials = email => {
  const value = String(email || '').split('@')[0].replace(/[^a-z0-9]+/gi, ' ').trim();
  const parts = value.split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : value.slice(0, 2) || '?').toUpperCase();
};
const clearLocalDrafts = () => {
  try { Object.keys(localStorage).filter(key => key.startsWith('codeground:draft:v1:')).forEach(key => localStorage.removeItem(key)); } catch { /* Local storage may be unavailable. */ }
};
const noteIndex = new Map(catalog.map(note => [`${note.repo}/${note.id}`, note]));
const getNote = (repo, id) => noteIndex.get(`${repo}/${id}`);
const notesByRepo = catalog.reduce((map, note) => {
  if (!map.has(note.repo)) map.set(note.repo, []);
  map.get(note.repo).push(note); return map;
}, new Map());
const searchIndex = catalog.filter(note => note.id !== 'behavioral-questions').map(note => ({ note, text: `${note.title} ${note.id} ${note.repo}`.toLowerCase() }));
const movedBehavioralTitles = [
  'Why are you looking for a new opportunity?',
  'Why do you want to join this company?',
  'How do you design a RESTful API?',
  'What does your day-to-day work look like?',
  'What do you expect from your next role?',
  'Explain your Agile/Scrum sprint flow.',
  'How do you handle changing requirements during a sprint?',
  'Explain the process from coding locally to deploying to production.',
  'How does your team perform code reviews?',
  'How do you deploy your application?',
  'What do you monitor after a production deployment?',
  'What do you do if a deployment fails?',
  'How do you rollback a production release?',
  'What is SDLC, and what are its main phases?'
];
const existingBehavioralQuestions = catalog
  .filter(note => note.repo === 'interview' && /^behavioral-\d{2}$/.test(note.id))
  .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
const movedBehavioralQuestions = movedBehavioralTitles.map((title, index) => ({
  repo: 'interview', id: `behavioral-extra-${String(index + 1).padStart(2, '0')}`, title,
  file: 'features/home/project-stories/content/behavioral-questions.html', sourceQuestion: index + 7
}));
const behavioralQuestions = [...movedBehavioralQuestions, ...existingBehavioralQuestions];
let movedBehavioralContentPromise;
function loadMovedBehavioralContent() {
  movedBehavioralContentPromise ??= (async () => {
    const sourceHtml = await loadNoteContent({ repo: 'interview', id: 'behavioral-questions', file: 'features/home/project-stories/content/behavioral-questions.html' });
    const sourceDoc = new DOMParser().parseFromString(sourceHtml, 'text/html');
    const content = new Map();
    [...sourceDoc.querySelectorAll('h2')].forEach(heading => {
      const match = heading.textContent.trim().match(/^(\d+)\./);
      if (!match || Number(match[1]) < 7) return;
      const answerNodes = [];
      for (let sibling = heading.nextElementSibling; sibling && sibling.tagName !== 'H2'; sibling = sibling.nextElementSibling) answerNodes.push(sibling.outerHTML);
      content.set(Number(match[1]), { title: heading.textContent.replace(/^\d+\.\s*/, '').trim(), html: answerNodes.join('') });
    });
    return content;
  })();
  return movedBehavioralContentPromise;
}
const libraryNavigation = {};
const navigationRequests = new Map();
const openGroups = new Set();
let openTab = null, closeTimer;
async function loadLibraryNavigation(repo) {
  try {
    const doc = new DOMParser().parseFromString(await fetchText(`library/${repo}/index.html`), 'text/html');
    const sections = [];
    const used = new Set();
    let section;
    const cleanLabel = element => {
      const copy = element.cloneNode(true);
      copy.querySelectorAll('span').forEach(span => span.remove());
      return copy.textContent.replace(/\s+/g, ' ').trim();
    };
    const idsIn = element => [...element.querySelectorAll('[data-note]')].map(link => link.dataset.note).filter(id => {
      if (!getNote(repo, id) || used.has(id)) return false;
      used.add(id); return true;
    });
    for (const element of doc.querySelector('#sidebar').children) {
      if (element.matches('.nav-section,.sidebar-section-label')) {
        section = { title: element.textContent.trim(), items: [] }; sections.push(section);
      } else if (element.matches('.nav-group,.sidebar-group')) {
        const heading = element.querySelector('.nav-group-label,.sidebar-group-header');
        const ids = idsIn(element);
        if (ids.length && section) section.items.push({ title: cleanLabel(heading), ids });
      } else if (element.matches('[data-note]') && section) {
        const id = element.dataset.note;
        if (getNote(repo, id) && !used.has(id)) { used.add(id); section.items.push({ id }); }
      }
    }
    const extra = (notesByRepo.get(repo) || []).filter(note => !used.has(note.id));
    if (extra.length) sections.push({ title: 'More topics', items: [{ title: 'Additional notes', ids: extra.map(note => note.id) }] });
    libraryNavigation[repo] = sections;
  } catch { /* Catalog-based topic links remain available if source navigation cannot load. */ }
}
function tabFor(note) {
  if (note.repo === 'aws') return 'devops';
  if (note.repo !== 'interview') return note.repo;
  for (const [tab, sections] of Object.entries(groups)) if (sections.some(([, ids]) => ids.includes(note.id))) return tab;
  return 'home';
}
const noteRoute = note => `#${tabFor(note)}/${note.repo}/${note.id}`;
const defaultRoute = tab => tab === 'home' ? '#home' : tab === 'practice' ? '#practice/tasks' : (tab === 'sd' || tab === 'genai') ? `#${tab}/${tab}/home` : `#${tab}/interview/${groups[tab][0][1][0]}`;
let routeVersion = 0;
document.querySelector('#app').innerHTML = `
  <header class="topbar"><div class="brand-group"><a class="brand" href="#home"><span class="brand-icon">&lt;/&gt;</span><span>CodeGround</span></a></div><nav class="tabs" aria-label="Main navigation">${tabs.map((tab, i) => `<button class="nav-tab" data-tab="${slugs[i]}" aria-expanded="false" aria-controls="topic-menu">${tab}<span class="nav-chevron" aria-hidden="true"></span></button>`).join('')}</nav><div class="toplinks"><input class="search" type="search" aria-label="Search all notes" placeholder="Search all notes…"><a class="profile-link" href="#profile" aria-label="Open profile"><span class="profile-avatar">?</span><span class="profile-label">Profile</span></a></div></header>
  <section id="topic-menu" class="mega-menu" aria-label="Topic navigation" hidden><div class="mega-header"><button class="mega-close" aria-label="Close topic menu">×</button></div><div class="mega-columns"></div></section><div class="workspace"><main class="main" id="main"></main></div>`;
const main = document.querySelector('#main');
const search = document.querySelector('.search');
const profileLink = document.querySelector('.profile-link');
const profileAvatar = document.querySelector('.profile-avatar');
const topicMenu = document.querySelector('.mega-menu');
const topicContent = document.querySelector('.mega-columns');
async function updateProfileControl(session) {
  const client = await loadSupabase();
  const current = session === undefined
    ? (client ? (await client.auth.getSession()).data.session : null)
    : session;
  const email = current?.user?.email || '';
  profileAvatar.textContent = initials(email);
  profileLink.classList.toggle('signed-in', Boolean(email));
  profileLink.title = email ? `Signed in as ${email}` : 'Open profile and sign in';
}
updateProfileControl();
function closeDropdown(restoreFocus = false) {
  clearTimeout(closeTimer);
  const trigger = document.querySelector('[data-tab="' + openTab + '"]');
  document.querySelectorAll('[data-tab]').forEach(button => button.setAttribute('aria-expanded', 'false'));
  topicMenu.hidden = true; openTab = null;
  if (restoreFocus) trigger?.focus();
}
function scheduleClose() { clearTimeout(closeTimer); closeTimer = setTimeout(() => { if (!topicMenu.contains(document.activeElement)) closeDropdown(); }, 220); }
function positionDropdown(tab) {
  const sizes = { home: [680, 3], backend: [560, 2], practice: [310, 1], devops: [640, 3], web: [580, 2], sd: [680, 2], genai: [680, 2] };
  const [preferredWidth, columns] = sizes[tab];
  const width = Math.min(preferredWidth, window.innerWidth - 24);
  const trigger = document.querySelector('[data-tab="' + tab + '"]').getBoundingClientRect();
  topicMenu.style.width = width + 'px';
  topicMenu.style.left = Math.max(12, Math.min(trigger.left - 12, window.innerWidth - width - 12)) + 'px';
  const top = document.querySelector('.topbar').getBoundingClientRect().bottom - 1;
  topicMenu.style.top = top + 'px';
  topicMenu.style.setProperty('--menu-top', top + 'px');
  topicMenu.style.setProperty('--topic-columns', String(window.innerWidth <= 700 ? 1 : columns));
}
function openDropdown(tab) {
  clearTimeout(closeTimer); openTab = tab; positionDropdown(tab);
  document.querySelectorAll('[data-tab]').forEach(button => button.setAttribute('aria-expanded', String(button.dataset.tab === tab)));
  topicMenu.setAttribute('aria-label', tabs[slugs.indexOf(tab)] + ' topics');
  topicContent.classList.toggle('practice-links', tab === 'practice');
  topicMenu.classList.toggle('library-menu', tab === 'sd' || tab === 'genai');
  renderDropdown(tab, currentActive(tab)); topicMenu.hidden = false;
}
function currentActive(tab) {
  const [path] = location.hash.slice(1).split('?');
  const [selectedTab, repo, id] = path.split('/');
  if (selectedTab !== tab) return '';
  return repo === 'aws' ? 'aws' : repo === 'react-tasks' ? '@react-tasks' : repo === 'debugging' ? '@debugging' : repo === 'workspace' ? '@workspace' : ['tasks', 'project-coding', 'incidents'].includes(repo) ? '@tasks' : id || '@overview';
}
document.querySelectorAll('[data-tab]').forEach(button => {
  button.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') openDropdown(button.dataset.tab); });
  button.addEventListener('pointerleave', scheduleClose);
  button.addEventListener('click', () => { if (openTab === button.dataset.tab && button.dataset.clicked === 'true') { button.dataset.clicked = ''; closeDropdown(); } else { document.querySelectorAll('[data-tab]').forEach(item => item.dataset.clicked = ''); button.dataset.clicked = 'true'; openDropdown(button.dataset.tab); } });
  button.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') { event.preventDefault(); openDropdown(button.dataset.tab); topicContent.querySelector('a')?.focus(); }
    if (['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault(); const buttons = [...document.querySelectorAll('[data-tab]')], index = buttons.indexOf(button);
      const next = buttons[(index + (event.key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length]; next.focus(); if (openTab) openDropdown(next.dataset.tab);
    }
  });
});
topicMenu.addEventListener('pointerenter', () => clearTimeout(closeTimer));
topicMenu.addEventListener('pointerleave', scheduleClose);
topicMenu.querySelector('.mega-close').addEventListener('click', () => closeDropdown(true));
topicMenu.addEventListener('click', event => { if (event.target.closest('a')) closeDropdown(); });
document.addEventListener('pointerdown', event => { if (!topicMenu.contains(event.target) && !event.target.closest('[data-tab]')) closeDropdown(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && openTab) { event.preventDefault(); closeDropdown(true); } });
window.addEventListener('resize', () => closeDropdown());

function sidebarLink(tab, repo, id, activeId) {
  const href = id === '@overview' ? '#home' : id === '@tasks' ? '#practice/tasks' : id === '@workspace' ? '#practice/workspace' : id === '@debugging' ? '#practice/debugging' : id === '@react-tasks' ? '#web/react-tasks' : noteRoute(getNote(repo, id) || { repo, id });
  return `<a class="side-link ${id === activeId ? 'active' : ''}" href="${href}" ${id === activeId ? 'aria-current="page"' : ''}>${escape(names[id] || getNote(repo, id)?.title || id)}</a>`;
}
function renderDropdown(tab, activeId) {
  const repo = tab === 'sd' || tab === 'genai' ? tab : 'interview';
  const link = id => sidebarLink(tab, repo, id, activeId);
  if (tab === 'sd' || tab === 'genai') {
    const navigation = tab === 'sd' ? systemDesignNavigation : genaiNavigation;
    const validIds = item => item.ids.filter(id => getNote(repo, id));
    topicContent.innerHTML = navigation.map((section, sectionIndex) => `<section class="side-section"><h2 class="side-section-title">${escape(section.title)}</h2><div class="topic-list">${(section.links || []).filter(id => getNote(repo, id)).map(link).join('')}${(section.groups || []).map((item, itemIndex) => { const ids = validIds(item); return `<details class="topic-group" data-group="${escape(`${tab}:${sectionIndex}:${itemIndex}`)}"><summary><span class="group-chevron" aria-hidden="true">&#8250;</span><span>${escape(item.title)}</span><span class="topic-count">${ids.length}</span></summary><div class="topic-list">${ids.map(link).join('')}</div></details>`; }).join('')}</div></section>`).join('');
    topicContent.querySelectorAll('[data-group]').forEach(detail => detail.addEventListener('toggle', () => { detail.open ? openGroups.add(detail.dataset.group) : openGroups.delete(detail.dataset.group); }));
    return;
  }
  const subgroup = (title, ids, key) => `<details class="topic-group" data-group="${escape(key)}" ${ids.includes(activeId) || openGroups.has(key) ? 'open' : ''}><summary><span class="group-chevron" aria-hidden="true">›</span><span>${escape(title)}</span><span class="topic-count">${ids.length}</span></summary><div class="topic-list">${ids.map(link).join('')}</div></details>`;
  if (libraryNavigation[tab]) {
    topicContent.innerHTML = libraryNavigation[tab].map((section, index) => `<section class="side-section"><h2 class="side-section-title">${escape(section.title)}</h2><div class="topic-list">${section.items.map((item, itemIndex) => item.id ? link(item.id) : subgroup(item.title, item.ids, `${tab}:${index}:${itemIndex}`)).join('')}</div></section>`).join('');
    topicContent.querySelectorAll('[data-group]').forEach(detail => detail.addEventListener('toggle', () => { detail.open ? openGroups.add(detail.dataset.group) : openGroups.delete(detail.dataset.group); }));
    return;
  }
  let sections = groups[tab];
  if (tab === 'sd' || tab === 'genai') {
    const notes = notesByRepo.get(tab) || [];
    sections = [['Getting started', ['home']], ['Topics', notes.filter(note => note.id !== 'home' && !note.id.startsWith('q-')).map(note => note.id)], ['Design questions', notes.filter(note => note.id.startsWith('q-')).map(note => note.id)]];
  }
  topicContent.innerHTML = (sections || []).filter(([, ids]) => ids.length).map(([title, ids, nested]) => `<section class="side-section"><h2 class="side-section-title">${escape(title)}</h2><div class="topic-list">${ids.map(link).join('')}${nested ? subgroup(nested.title, nested.ids, `${tab}:behavioral-questions`) : ''}</div></section>`).join('');
  topicContent.querySelectorAll('[data-group]').forEach(detail => detail.addEventListener('toggle', () => { detail.open ? openGroups.add(detail.dataset.group) : openGroups.delete(detail.dataset.group); }));
}
function dashboard() {
  main.innerHTML = `<div class="page">
    <div class="cards">${slugs.slice(1).map((slug, i) => {
      return `<a class="card" href="${defaultRoute(slug)}"><div class="card-icon">${['BE', '{ }', '&gt;_', '&lt;/&gt;', 'SD', 'AI'][i]}</div><h3>${tabs[i + 1]}</h3><p>${labels[slug]}</p><div class="card-footer"><span aria-hidden="true">↗</span></div></a>`;
    }).join('')}</div></div>`;
}
async function showNote(repo, id, version) {
  const movedQuestion = movedBehavioralQuestions.find(question => question.id === id);
  const note = getNote(repo, id) || movedQuestion;
  if (!note) { main.innerHTML = '<div class="error"><h1>Note not found</h1><a href="#home">Return home</a></div>'; return; }
  const behavioralQuestion = repo === 'interview' && (/^behavioral-\d{2}$/.test(id) || Boolean(movedQuestion));
  const behavioralIndex = behavioralQuestions.findIndex(question => question.id === id);
  main.innerHTML = '<div class="loading" role="status">Loading your notes…</div>';
  try {
    let html = movedQuestion ? '' : await loadNoteContent(note);
    if (version !== routeVersion) return;
    if (movedQuestion) {
      const movedContent = await loadMovedBehavioralContent();
      const answer = movedContent.get(movedQuestion.sourceQuestion);
      if (answer) {
        html = `<div class="section-header"><div class="tag">Behavioral</div><h1>🗣️ ${escape(answer.title)}</h1><p>Behavioral question ${behavioralIndex + 1} of ${behavioralQuestions.length}.</p></div><div class="note-body behavioral-migrated-answer">${answer.html}</div>`;
      }
    }
    const awsPage = repo === 'aws' || (repo === 'interview' && id === 'aws');
    const awsSidebar = awsPage ? `<nav class="aws-sidebar" aria-label="AWS services"><div class="aws-sidebar-heading">AWS learning path</div><a href="#devops/interview/aws" ${repo === 'interview' ? 'aria-current="page"' : ''}><span class="aws-step">⌂</span>Overview</a>${featureCatalog.aws.map((service, index) => `<a href="#devops/aws/${service}" ${service === id && repo === 'aws' ? 'aria-current="page"' : ''}><span class="aws-step">${String(index + 1).padStart(2, '0')}</span>${escape(getNote('aws', service)?.title || service)}</a>`).join('')}</nav>` : '';
    const behavioralSidebar = behavioralQuestion ? `<aside class="behavioral-sidebar" aria-label="Behavioral interview questions"><div class="behavioral-sidebar-heading">Behavioral questions</div><label class="behavioral-sidebar-search"><input type="search" placeholder="Search questions" aria-label="Search behavioral questions"></label><div class="behavioral-sidebar-list">${behavioralQuestions.map((question, index) => `<a href="${noteRoute(question)}" class="behavioral-sidebar-link" ${question.id === id ? 'aria-current="page"' : ''}><span class="behavioral-sidebar-dot" aria-hidden="true"></span><span class="behavioral-sidebar-title">${index + 1}. ${escape(question.title.replace(/^ðŸ—£ï¸\s*/, ''))}</span></a>`).join('')}</div></aside>` : '';
    const previousBehavioral = behavioralQuestions[behavioralIndex - 1];
    const nextBehavioral = behavioralQuestions[behavioralIndex + 1];
    const readerLabel = behavioralQuestion ? 'Home / Behavioral questions' : (awsPage ? 'DevOps / AWS' : `${escape(tabs[slugs.indexOf(tabFor(note))])} / ${escape(note.title)}`);
    const behavioralNav = behavioralQuestion ? `<nav class="behavioral-question-nav" aria-label="Behavioral question navigation"><a class="behavioral-question-nav-button" href="${previousBehavioral ? noteRoute(previousBehavioral) : '#'}" ${previousBehavioral ? '' : 'aria-disabled="true" tabindex="-1"'}>← Previous</a><span>${behavioralIndex + 1} of ${behavioralQuestions.length}</span><a class="behavioral-question-nav-button" href="${nextBehavioral ? noteRoute(nextBehavioral) : '#'}" ${nextBehavioral ? '' : 'aria-disabled="true" tabindex="-1"'}>Next →</a></nav>` : '';
    main.innerHTML = `<div class="reader ${awsPage ? 'aws-reader' : ''} ${behavioralQuestion ? 'behavioral-reader' : ''}">${awsSidebar}${behavioralSidebar}<div class="reader-content"><div class="reader-bar"><span>${readerLabel}</span>${behavioralNav}</div><iframe class="note-frame" data-note="${escape(`${repo}/${id}`)}" title="${escape(note.title)}"></iframe></div></div>`;
    const base = new URL(import.meta.env.BASE_URL, location.href).href;
    const libraryStyles = repo === 'sd' ? systemDesignStyles : repo === 'genai' ? genaiStyles : interviewLibraryStyles;
    const frame = main.querySelector('iframe');
    // Keep imported CSS isolated so all three note formats retain their original styling.
    frame.onload = () => {
      const doc = frame.contentDocument;
      doc.addEventListener('pointerdown', () => closeDropdown());
      if (repo === 'interview' && id === 'sql-snippets') {
        import('../features/backend-practice/sql/sql-runner.js').then(({ mountSqlRunners }) => {
          if (version === routeVersion && frame.contentDocument === doc) mountSqlRunners(doc);
        });
      }
      if (repo === 'interview' && id === 'java-snippets') {
        import('../features/backend-practice/java-stream/stream-runner.js').then(({ mountStreamRunners }) => {
          if (version === routeVersion && frame.contentDocument === doc) mountStreamRunners(doc);
        });
      }
      if (repo === 'interview' && id === 'java-interview-questions') {
        import('../features/backend-practice/java-interview/interview-questions-runner.js').then(({ mountInterviewQuestionDrawer }) => {
          if (version === routeVersion && frame.contentDocument === doc) mountInterviewQuestionDrawer(doc);
        });
      }
      if (repo === 'interview' && id === 'react-interview-questions') {
        import('../features/web/frameworks/react-interview-questions-runner.js').then(({ mountReactInterviewQuestionDrawer }) => {
          if (version === routeVersion && frame.contentDocument === doc) mountReactInterviewQuestionDrawer(doc);
        });
      }
      if (id === 'behavioral-index') {
        const section = doc.querySelector('.section');
        if (section) {
          section.className = 'behavioral-home';
          section.innerHTML = `<header class="behavioral-home-header"><div><p class="behavioral-home-eyebrow">Behavioral interview preparation</p><h1>Behavioral Questions</h1><p>Choose a question to review its story and follow-up questions.</p></div><span class="behavioral-home-total">${behavioralQuestions.length} questions</span></header><div class="behavioral-home-toolbar"><input type="search" aria-label="Search behavioral questions" placeholder="Search by question"><span class="behavioral-home-shown">${behavioralQuestions.length} shown</span></div><div class="behavioral-home-columns" aria-hidden="true"><span>#</span><span>Question</span></div><ol class="behavioral-home-list">${behavioralQuestions.map((question, index) => `<li><a href="#${question.id}"><span class="behavioral-home-number">${index + 1}</span><span><strong>${escape(question.title.replace(/^ðŸ—£ï¸\s*/, ''))}</strong></span></a></li>`).join('')}</ol>`;
          const input = section.querySelector('input');
          const shown = section.querySelector('.behavioral-home-shown');
          const items = [...section.querySelectorAll('.behavioral-home-list li')];
          input.addEventListener('input', () => { const query = input.value.trim().toLowerCase(); let count = 0; items.forEach(item => { const visible = !query || item.textContent.toLowerCase().includes(query); item.hidden = !visible; if (visible) count += 1; }); shown.textContent = `${count} shown`; });
        }
      }
      doc.addEventListener('click', event => {
        const link = event.target.closest('a');
        if (!link) return;
        const href = link.getAttribute('href') || '';
        const hash = href.startsWith('#') ? href.slice(1) : '';
        const targetNote = getNote(repo, hash) || movedBehavioralQuestions.find(question => question.id === hash);
        if (awsPage && hash && getNote('aws', hash)) { event.preventDefault(); location.hash = noteRoute(getNote('aws', hash)); }
        else if (targetNote) { event.preventDefault(); location.hash = noteRoute(targetNote); }
        else if (hash) {
          const target = doc.getElementById(hash);
          if (target) { event.preventDefault(); target.scrollIntoView({ behavior: 'smooth' }); }
        } else if (/^https?:/.test(href)) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
      });
    };
    frame.srcdoc = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="${base}"><style>${libraryStyles}</style><style>${readerStyles}</style>${awsPage ? `<style>${awsStyles}</style>` : ''}</head><body><main id="main"><div class="section active ${awsPage ? 'aws-lesson' : ''}">${html}</div></main></body></html>`;
    if (behavioralQuestion) {
      const input = main.querySelector('.behavioral-sidebar-search input');
      const links = [...main.querySelectorAll('.behavioral-sidebar-link')];
      input?.addEventListener('input', () => {
        const query = input.value.trim().toLowerCase();
        links.forEach(link => { link.hidden = Boolean(query && !link.textContent.toLowerCase().includes(query)); });
      });
      const activeLink = main.querySelector('.behavioral-sidebar-link[aria-current="page"]');
      if (activeLink) requestAnimationFrame(() => activeLink.scrollIntoView({ block: 'center', inline: 'nearest' }));
    }
  } catch (error) {
    if (version === routeVersion) main.innerHTML = `<div class="error">${escape(error.message)} <a href="#home">Return home</a></div>`;
  }
}
function showWorkspace(project = false, topicTasks = false, scenarioId = '', taskId = '', debugging = false) {
  const params = new URLSearchParams();
  if (debugging) params.set('bank', 'debugging');
  else if (topicTasks) params.set('bank', 'topics');
  else if (project) params.set('bank', 'project');
  if (project && scenarioId) params.set('scenario', scenarioId);
  if (taskId) params.set('task', taskId);
  const query = params.toString();
  main.innerHTML = `<div class="reader"><iframe class="note-frame" title="${debugging ? 'Java & Spring Practice MCQs' : project ? 'ReidyAI Coding Exercises' : 'Java Practice Exercises'}" src="${import.meta.env.BASE_URL}practice.html${query ? '?' + query : ''}"></iframe></div>`;
  const frame = main.querySelector('iframe');
  frame.addEventListener('load', () => frame.contentDocument?.addEventListener('pointerdown', () => closeDropdown()));
}
function showReactWorkspace(taskId = '') {
  const params = new URLSearchParams({ bank: 'react' });
  if (taskId) params.set('task', taskId);
  main.innerHTML = `<div class="reader"><iframe class="note-frame" title="React Coding Tasks" src="${import.meta.env.BASE_URL}practice.html?${params}"></iframe></div>`;
  main.querySelector('iframe').addEventListener('load', event => event.target.contentDocument?.addEventListener('pointerdown', () => closeDropdown()));
}
function showSearch(query) {
  const normalizedQuery = query.toLowerCase();
  const matches = searchIndex.filter(entry => entry.text.includes(normalizedQuery)).map(entry => entry.note);
  main.innerHTML = `<div class="page"><div class="eyebrow">All learning areas</div><h1>Search your library.</h1><p class="muted">${matches.length} topic matches for “${escape(query)}”</p>${matches.map(note => `<a class="result" href="${noteRoute(note)}">${escape(note.title)}<small>${escape(tabs[slugs.indexOf(tabFor(note))])} · ${escape(note.repo)}</small></a>`).join('') || '<p>No matching topics. Try Java, cache, RAG, or Docker.</p>'}</div>`;
}
function showProfile() {
  main.innerHTML = `<div class="profile-page"><div class="profile-card"><p class="eyebrow">CodeGround account</p><div class="profile-hero"><div class="profile-avatar profile-avatar-large">?</div><div><h1>Your profile</h1><p class="muted">Manage your practice account and cloud-saved work.</p></div></div><div id="profile-content" class="profile-content"><p class="loading">Loading profile…</p></div></div></div>`;
  const content = main.querySelector('#profile-content');
  async function renderProfile(sessionOverride) {
    const client = await loadSupabase();
    const session = sessionOverride === undefined
      ? (client ? (await client.auth.getSession()).data.session : null)
      : sessionOverride;
    const user = session?.user;
    const avatar = main.querySelector('.profile-avatar-large');
    avatar.textContent = initials(user?.email);
    if (!client) {
      content.innerHTML = '<div class="profile-empty"><h2>Cloud saving is not configured</h2><p>Set the Supabase environment variables to use profiles and cloud saving.</p></div>';
      return;
    }
    if (!user) {
      content.innerHTML = `<h2>Sign in to your profile</h2><p class="muted">Your practice drafts stay local until you sign in and choose Submit &amp; Save.</p><form class="profile-auth-form"><label>Email<input type="email" name="email" required autocomplete="email"></label><label>Password<input type="password" name="password" required minlength="6" autocomplete="current-password"></label><div class="profile-actions"><button type="submit">Sign in</button><button type="button" data-profile-signup>Create account</button></div><p class="profile-message" role="status"></p></form>`;
      const form = content.querySelector('form');
      const message = content.querySelector('.profile-message');
      const credentials = () => ({ email: form.elements.email.value.trim(), password: form.elements.password.value });
      form.addEventListener('submit', async event => { event.preventDefault(); message.textContent = 'Signing in…'; const result = await client.auth.signInWithPassword(credentials()); message.textContent = result.error ? result.error.message : 'Signed in successfully.'; if (!result.error) renderProfile(); });
      content.querySelector('[data-profile-signup]').addEventListener('click', async () => { message.textContent = 'Creating account…'; const result = await client.auth.signUp(credentials()); message.textContent = result.error ? result.error.message : result.data.session ? 'Account created and signed in.' : 'Account created. Check your email if confirmation is enabled.'; if (!result.error && result.data.session) renderProfile(); });
      return;
    }
    const created = user.created_at ? new Date(user.created_at).toLocaleDateString() : 'Unknown';
    content.innerHTML = `<div class="profile-details"><div><span>Email</span><strong>${escape(user.email || 'Unknown')}</strong></div><div><span>Account created</span><strong>${escape(created)}</strong></div><div><span>Cloud drafts</span><strong>Available</strong></div></div><div class="profile-actions"><button type="button" data-profile-signout>Sign out</button><a class="profile-secondary" href="#practice/tasks">Practice tasks</a></div><p class="profile-message" role="status"></p>`;
    content.querySelector('[data-profile-signout]').addEventListener('click', async () => { const result = await client.auth.signOut(); const message = content.querySelector('.profile-message'); message.textContent = result.error ? result.error.message : 'Signed out.'; if (!result.error) { clearLocalDrafts(); updateProfileControl(null); renderProfile(null); } });
  }
  renderProfile();
}
function router() {
  clearTimeout(searchTimer);
  closeDropdown();
  const version = ++routeVersion;
  const [path, queryString = ''] = location.hash.slice(1).split('?');
  const [requestedTab, repo, id] = path.split('/');
  if (requestedTab === 'search') {
    const query = new URLSearchParams(location.hash.split('?')[1]).get('q') || '';
    search.value = query; showSearch(query); return;
  }
  if (requestedTab === 'profile') { search.value = ''; showProfile(); return; }
  const tab = slugs.includes(requestedTab) ? requestedTab : 'home';
  search.value = '';
  document.querySelectorAll('[data-tab]').forEach(link => { link.classList.toggle('active', link.dataset.tab === tab); link.setAttribute('aria-current', link.dataset.tab === tab ? 'page' : 'false'); });

  closeDropdown();
  main.scrollTop = 0;
  if (tab === 'home' && !repo) dashboard();
  else if (tab === 'practice' && repo === 'workspace' && id === 'production') location.replace(`#practice/tasks?scenario=${encodeURIComponent(new URLSearchParams(queryString).get('scenario') || 'n-plus-one')}`);
  else if (tab === 'practice' && repo === 'workspace') showWorkspace(false, false, '', new URLSearchParams(queryString).get('task') || '');
  else if (tab === 'practice' && repo === 'debugging') showWorkspace(false, false, '', '', true);
  else if (tab === 'practice' && repo === 'incidents') location.replace(`#practice/tasks?scenario=${encodeURIComponent(id || 'n-plus-one')}`);
  else if (tab === 'practice' && repo === 'project-coding') showWorkspace(true);
  else if (tab === 'practice' && (!repo || repo === 'tasks')) showWorkspace(true, true, new URLSearchParams(queryString).get('scenario') || (id === 'production' ? 'n-plus-one' : ''), new URLSearchParams(queryString).get('task') || '');
  else if (tab === 'practice' && repo === 'task-board') location.replace('#practice/tasks');
  else if (tab === 'web' && repo === 'react-tasks') showReactWorkspace(new URLSearchParams(queryString).get('task') || '');
  else if (repo && id) showNote(repo, id, version);
  else { location.replace(defaultRoute(tab)); }
}
let searchTimer;
search.addEventListener('input', () => {
  clearTimeout(searchTimer);
  const query = search.value.trim();
  closeDropdown();
  if (!query) { router(); return; }
  ++routeVersion;
  searchTimer = setTimeout(() => showSearch(query), 120);
});
search.addEventListener('keydown', event => { if (event.key === 'Enter' && search.value.trim()) location.hash = `search/?q=${encodeURIComponent(search.value.trim())}`; });
window.addEventListener('hashchange', router);
router();
