(() => {
  const STORAGE_KEY = 'noteflow_workspace_v2';
  const REMINDERS_KEY = 'noteflow_reminders_v2';

  const BLOCK_TYPES = [
    { type: 'p', label: 'Text', icon: 'Aa', hint: 'Normaler Absatz' },
    { type: 'h1', label: 'Überschrift 1', icon: 'H1', hint: 'Große Überschrift' },
    { type: 'h2', label: 'Überschrift 2', icon: 'H2', hint: 'Mittlere Überschrift' },
    { type: 'h3', label: 'Überschrift 3', icon: 'H3', hint: 'Kleine Überschrift' },
    { type: 'todo', label: 'Aufgabe', icon: '☑', hint: 'Checkliste mit Haken' },
    { type: 'bullet', label: 'Liste', icon: '•', hint: 'Aufzählungspunkt' },
    { type: 'callout', label: 'Hinweis', icon: '💡', hint: 'Hervorgehobene Box' },
    { type: 'quote', label: 'Zitat', icon: '❝', hint: 'Eingerücktes Zitat' },
    { type: 'code', label: 'Code', icon: '</>', hint: 'Code-Block' },
    { type: 'divider', label: 'Trennlinie', icon: '—', hint: 'Horizontale Linie' }
  ];

  const EMOJIS = [
    '📄', '📝', '📌', '🚀', '💡', '✅',
    '📅', '📚', '💼', '🏠', '🎯', '⚡',
    '🧠', '🔥', '🎨', '🛠️', '💰', '🌿'
  ];

  function uid() {
    return 'id_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }

  function createDefaultWorkspace() {
    const welcomeId = uid();
    const subId = uid();
    return {
      theme: 'light',
      activePageId: welcomeId,
      pages: [
        {
          id: welcomeId,
          title: 'Willkommen bei NoteFlow',
          icon: '🚀',
          parentId: null,
          expanded: true,
          updatedAt: Date.now(),
          deleted: false,
          blocks: [
            { id: uid(), type: 'callout', content: 'NoteFlow v2: Sync über Supabase (PC & iPhone), smarter Verhaltenslerner & echte Push-Erinnerungen!', checked: false },
            { id: uid(), type: 'h2', content: 'Erste Schritte', checked: false },
            { id: uid(), type: 'todo', content: 'Unten links auf "Cloud-Sync verbinden" klicken & anmelden', checked: false },
            { id: uid(), type: 'todo', content: 'Auf PC und iPhone "Push aktivieren" antippen', checked: false },
            { id: uid(), type: 'todo', content: 'Beim Block-Menü (⋮⋮) eine Erinnerung testen', checked: false }
          ]
        },
        {
          id: subId,
          title: 'Tagesroutine',
          icon: '⚡',
          parentId: welcomeId,
          expanded: true,
          updatedAt: Date.now(),
          deleted: false,
          blocks: [
            { id: uid(), type: 'todo', content: 'Wasser trinken', checked: false },
            { id: uid(), type: 'todo', content: 'Tagesziele festlegen', checked: false }
          ]
        }
      ]
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('noteflow_workspace_v1');
      if (!raw) return createDefaultWorkspace();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.pages) || parsed.pages.length === 0) return createDefaultWorkspace();
      return parsed;
    } catch (e) {
      return createDefaultWorkspace();
    }
  }

  function loadReminders() {
    try {
      const raw = localStorage.getItem(REMINDERS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  let state = loadState();
  let reminders = loadReminders();
  let deferredPrompt = null;
  let slashState = { open: false, blockId: null, query: '', selectedIndex: 0 };
  let activeAutocomplete = { blockId: null, pattern: null, el: null };
  let activeReminderBlockId = null;
  let syncTimers = new Map();
  let currentUser = null;

  let cfg = window.NOTEFLOW_CONFIG || {};
  let isSupabaseConfigured = false;
  let sb = null;

  function initSupabaseClient() {
    cfg = window.NOTEFLOW_CONFIG || {};
    isSupabaseConfigured =
      typeof window.supabase !== 'undefined' &&
      !!cfg.SUPABASE_URL && !cfg.SUPABASE_URL.includes('DEIN-PROJEKT') &&
      !!cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_ANON_KEY.includes('DEIN_');
    sb = isSupabaseConfigured ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
  }
  initSupabaseClient();

  const els = {
    sidebar: document.getElementById('sidebar'),
    sidebarBackdrop: document.getElementById('sidebar-backdrop'),
    toggleSidebarBtn: document.getElementById('toggle-sidebar-btn'),
    closeSidebarBtn: document.getElementById('close-sidebar-btn'),
    pageTree: document.getElementById('page-tree'),
    newRootPageBtn: document.getElementById('new-root-page-btn'),
    openSearchBtn: document.getElementById('open-search-btn'),
    authBtn: document.getElementById('auth-btn'),
    authBtnLabel: document.getElementById('auth-btn-label'),
    enablePushBtn: document.getElementById('enable-push-btn'),
    pushBtnLabel: document.getElementById('push-btn-label'),
    installPwaBtn: document.getElementById('install-pwa-btn'),
    toggleThemeBtn: document.getElementById('toggle-theme-btn'),
    themeIcon: document.getElementById('theme-icon'),
    themeLabel: document.getElementById('theme-label'),
    themeColorMeta: document.getElementById('theme-color-meta'),
    exportBtn: document.getElementById('export-btn'),
    importBtn: document.getElementById('import-btn'),
    importFile: document.getElementById('import-file'),
    breadcrumb: document.getElementById('breadcrumb'),
    saveIndicator: document.getElementById('save-indicator'),
    pageIconBtn: document.getElementById('page-icon-btn'),
    pageTitleInput: document.getElementById('page-title-input'),
    routineBar: document.getElementById('routine-bar'),
    blocksContainer: document.getElementById('blocks-container'),
    addBlockBottomBtn: document.getElementById('add-block-bottom-btn'),
    slashMenu: document.getElementById('slash-menu'),
    blockMenu: document.getElementById('block-menu'),
    emojiMenu: document.getElementById('emoji-menu'),
    autocompleteBar: document.getElementById('autocomplete-bar'),
    autocompleteText: document.getElementById('autocomplete-text'),
    autocompleteApplyBtn: document.getElementById('autocomplete-apply-btn'),
    searchModal: document.getElementById('search-modal'),
    searchInput: document.getElementById('search-input'),
    searchResults: document.getElementById('search-results'),
    authModal: document.getElementById('auth-modal'),
    cloudConfigDetails: document.getElementById('cloud-config-details'),
    cfgUrl: document.getElementById('cfg-url'),
    cfgKey: document.getElementById('cfg-key'),
    cfgVapid: document.getElementById('cfg-vapid'),
    cfgSaveBtn: document.getElementById('cfg-save-btn'),
    cfgCopyBtn: document.getElementById('cfg-copy-btn'),
    cfgPasteBtn: document.getElementById('cfg-paste-btn'),
    authFormArea: document.getElementById('auth-form-area'),
    authLoggedArea: document.getElementById('auth-logged-area'),
    authUserEmail: document.getElementById('auth-user-email'),
    authEmail: document.getElementById('auth-email'),
    authPassword: document.getElementById('auth-password'),
    authLoginBtn: document.getElementById('auth-login-btn'),
    authSignupBtn: document.getElementById('auth-signup-btn'),
    authSyncNowBtn: document.getElementById('auth-sync-now-btn'),
    authLogoutBtn: document.getElementById('auth-logout-btn'),
    authMsg: document.getElementById('auth-msg'),
    reminderModal: document.getElementById('reminder-modal'),
    reminderBlockPreview: document.getElementById('reminder-block-preview'),
    reminderDatetime: document.getElementById('reminder-datetime'),
    reminderSaveBtn: document.getElementById('reminder-save-btn'),
    reminderDeleteBtn: document.getElementById('reminder-delete-btn'),
    reminderCancelBtn: document.getElementById('reminder-cancel-btn')
  };

  function visiblePages() {
    return state.pages.filter((p) => !p.deleted);
  }

  function saveLocalState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    localStorage.setItem(REMINDERS_KEY, JSON.stringify(reminders));
    els.saveIndicator.textContent = currentUser ? 'Cloud-Sync ✓' : 'Lokal gespeichert';
  }

  function queueCloudPageSync(page) {
    saveLocalState();
    if (!sb || !currentUser || !page) return;
    els.saveIndicator.textContent = 'Synchronisiere...';
    clearTimeout(syncTimers.get(page.id));
    syncTimers.set(page.id, setTimeout(async () => {
      const { error } = await sb.from('noteflow_pages').upsert({
        id: page.id,
        user_id: currentUser.id,
        title: page.title || '',
        icon: page.icon || '📄',
        parent_id: page.parentId || null,
        expanded: page.expanded !== false,
        blocks: page.blocks || [],
        updated_at: page.updatedAt || Date.now(),
        deleted: !!page.deleted
      });
      els.saveIndicator.textContent = error ? 'Offline (lokal)' : 'Cloud-Sync ✓';
    }, 450));
  }

  async function syncPatternToCloud(pattern) {
    if (!sb || !currentUser || !pattern) return;
    await sb.from('noteflow_patterns').upsert({
      id: currentUser.id.slice(0, 8) + '_' + pattern.id,
      user_id: currentUser.id,
      pattern_key: pattern.pattern_key,
      content: pattern.content,
      block_type: pattern.block_type,
      hour_counts: pattern.hour_counts,
      weekday_counts: pattern.weekday_counts,
      page_titles: pattern.page_titles,
      prev_contents: pattern.prev_contents,
      total_count: pattern.total_count,
      last_used_at: pattern.last_used_at
    });
  }

  function triggerLearn(block, page, prevContent, force = false) {
    if (!window.NoteFlowLearner || !block) return;
    const pat = window.NoteFlowLearner.recordEvent({
      content: block.content,
      blockType: block.type,
      pageTitle: page ? page.title : '',
      prevContent: prevContent || '',
      blockId: block.id,
      force
    });
    if (pat) syncPatternToCloud(pat);
  }

  async function pullFromCloud() {
    if (!sb || !currentUser) return;
    els.saveIndicator.textContent = 'Lade Cloud...';

    const [{ data: remotePages }, { data: remotePatterns }, { data: remoteReminders }] = await Promise.all([
      sb.from('noteflow_pages').select('*').eq('user_id', currentUser.id),
      sb.from('noteflow_patterns').select('*').eq('user_id', currentUser.id),
      sb.from('noteflow_reminders').select('*').eq('user_id', currentUser.id).eq('sent', false)
    ]);

    if (remotePages) {
      const localMap = new Map(state.pages.map((p) => [p.id, p]));
      const toUpload = [];

      for (const rp of remotePages) {
        const mapped = {
          id: rp.id,
          title: rp.title,
          icon: rp.icon,
          parentId: rp.parent_id,
          expanded: rp.expanded,
          blocks: rp.blocks || [],
          updatedAt: rp.updated_at,
          deleted: rp.deleted
        };
        const lp = localMap.get(rp.id);
        if (!lp || mapped.updatedAt >= (lp.updatedAt || 0)) {
          localMap.set(rp.id, mapped);
        } else {
          toUpload.push(lp);
        }
      }

      for (const lp of state.pages) {
        if (!remotePages.some((rp) => rp.id === lp.id)) {
          toUpload.push(lp);
        }
      }

      state.pages = Array.from(localMap.values());
      for (const up of toUpload) {
        await sb.from('noteflow_pages').upsert({
          id: up.id,
          user_id: currentUser.id,
          title: up.title || '',
          icon: up.icon || '📄',
          parent_id: up.parentId || null,
          expanded: up.expanded !== false,
          blocks: up.blocks || [],
          updated_at: up.updatedAt || Date.now(),
          deleted: !!up.deleted
        });
      }
    }

    if (remotePatterns && window.NoteFlowLearner) {
      window.NoteFlowLearner.setPatterns(remotePatterns);
    }

    if (remoteReminders) {
      reminders = remoteReminders;
    }

    saveLocalState();
    renderAll();
  }

  function subscribeRealtime() {
    if (!sb || !currentUser) return;
    sb.channel('noteflow-sync-' + currentUser.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'noteflow_pages', filter: 'user_id=eq.' + currentUser.id }, (payload) => {
        const rp = payload.new;
        if (!rp || !rp.id) return;
        const idx = state.pages.findIndex((p) => p.id === rp.id);
        const mapped = {
          id: rp.id,
          title: rp.title,
          icon: rp.icon,
          parentId: rp.parent_id,
          expanded: rp.expanded,
          blocks: rp.blocks || [],
          updatedAt: rp.updated_at,
          deleted: rp.deleted
        };
        if (idx === -1) {
          state.pages.push(mapped);
        } else if ((mapped.updatedAt || 0) > (state.pages[idx].updatedAt || 0)) {
          state.pages[idx] = mapped;
        } else {
          return;
        }
        saveLocalState();
        const activeEditing = document.activeElement && document.activeElement.closest('.editor-page');
        if (!activeEditing || mapped.id !== state.activePageId) {
          renderAll();
        } else {
          renderPageTree();
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'noteflow_patterns', filter: 'user_id=eq.' + currentUser.id }, (payload) => {
        if (payload.new && window.NoteFlowLearner) {
          window.NoteFlowLearner.setPatterns([payload.new]);
          renderRoutineBar();
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'noteflow_reminders', filter: 'user_id=eq.' + currentUser.id }, (payload) => {
        if (payload.eventType === 'DELETE' && payload.old) {
          reminders = reminders.filter((r) => r.id !== payload.old.id);
        } else if (payload.new) {
          const idx = reminders.findIndex((r) => r.id === payload.new.id);
          if (payload.new.sent) {
            if (idx !== -1) reminders.splice(idx, 1);
          } else if (idx === -1) {
            reminders.push(payload.new);
          } else {
            reminders[idx] = payload.new;
          }
        }
        saveLocalState();
        renderBlocks();
      })
      .subscribe();
  }

  function getActivePage() {
    const alive = visiblePages();
    let page = alive.find((p) => p.id === state.activePageId);
    if (!page) {
      if (alive.length === 0) {
        const fresh = { id: uid(), title: 'Neue Notiz', icon: '📄', parentId: null, expanded: true, updatedAt: Date.now(), deleted: false, blocks: [{ id: uid(), type: 'p', content: '', checked: false }] };
        state.pages.push(fresh);
        page = fresh;
      } else {
        page = alive[0];
      }
      state.activePageId = page.id;
    }
    return page;
  }

  function applyTheme() {
    const isDark = state.theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    els.themeIcon.textContent = isDark ? '☀️' : '🌙';
    els.themeLabel.textContent = isDark ? 'Hellmodus' : 'Dunkelmodus';
    els.themeColorMeta.setAttribute('content', isDark ? '#191919' : '#ffffff');
  }

  function setSidebarOpenMobile(open) {
    if (window.innerWidth <= 768) {
      els.sidebar.classList.toggle('collapsed', !open);
      els.sidebarBackdrop.classList.toggle('visible', open);
    }
  }

  function createPage(parentId = null) {
    const newPage = {
      id: uid(),
      title: '',
      icon: '📄',
      parentId,
      expanded: true,
      updatedAt: Date.now(),
      deleted: false,
      blocks: [{ id: uid(), type: 'p', content: '', checked: false }]
    };
    if (parentId) {
      const parent = state.pages.find((p) => p.id === parentId);
      if (parent) parent.expanded = true;
    }
    state.pages.push(newPage);
    state.activePageId = newPage.id;
    queueCloudPageSync(newPage);
    renderAll();
    els.pageTitleInput.focus();
    setSidebarOpenMobile(false);
  }

  function deletePage(pageId) {
    const alive = visiblePages();
    const toDelete = new Set([pageId]);
    let added = true;
    while (added) {
      added = false;
      for (const p of alive) {
        if (p.parentId && toDelete.has(p.parentId) && !toDelete.has(p.id)) {
          toDelete.add(p.id);
          added = true;
        }
      }
    }
    const now = Date.now();
    for (const p of state.pages) {
      if (toDelete.has(p.id)) {
        p.deleted = true;
        p.updatedAt = now;
        queueCloudPageSync(p);
      }
    }
    if (toDelete.has(state.activePageId)) {
      const remaining = visiblePages();
      state.activePageId = remaining[0] ? remaining[0].id : null;
    }
    saveLocalState();
    renderAll();
  }

  function renderPageTree() {
    els.pageTree.innerHTML = '';
    const alive = visiblePages();

    function buildBranch(parentId, depth) {
      const children = alive.filter((p) => p.parentId === parentId);
      for (const page of children) {
        const hasChildren = alive.some((p) => p.parentId === page.id);
        const row = document.createElement('div');
        row.className = 'tree-item' + (page.id === state.activePageId ? ' active' : '');
        row.style.paddingLeft = (8 + depth * 14) + 'px';

        const toggleBtn = document.createElement('button');
        toggleBtn.className = 'tree-toggle';
        toggleBtn.textContent = hasChildren ? (page.expanded ? '▼' : '▶') : '';
        if (hasChildren) {
          toggleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            page.expanded = !page.expanded;
            page.updatedAt = Date.now();
            queueCloudPageSync(page);
            renderPageTree();
          });
        }

        const iconSpan = document.createElement('span');
        iconSpan.textContent = page.icon || '📄';

        const titleSpan = document.createElement('span');
        titleSpan.className = 'tree-title';
        titleSpan.textContent = page.title || 'Unbenannt';

        const actions = document.createElement('div');
        actions.className = 'tree-actions';

        const addSubBtn = document.createElement('button');
        addSubBtn.className = 'tree-mini-btn';
        addSubBtn.title = 'Unterseite erstellen';
        addSubBtn.textContent = '+';
        addSubBtn.addEventListener('click', (e) => { e.stopPropagation(); createPage(page.id); });

        const delBtn = document.createElement('button');
        delBtn.className = 'tree-mini-btn danger';
        delBtn.title = 'Seite löschen';
        delBtn.textContent = '×';
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (confirm('Seite "' + (page.title || 'Unbenannt') + '" wirklich löschen?')) deletePage(page.id);
        });

        actions.appendChild(addSubBtn);
        actions.appendChild(delBtn);
        row.appendChild(toggleBtn);
        row.appendChild(iconSpan);
        row.appendChild(titleSpan);
        row.appendChild(actions);

        row.addEventListener('click', () => {
          state.activePageId = page.id;
          saveLocalState();
          renderAll();
          setSidebarOpenMobile(false);
        });

        els.pageTree.appendChild(row);
        if (hasChildren && page.expanded) buildBranch(page.id, depth + 1);
      }
    }

    buildBranch(null, 0);
  }

  function renderBreadcrumb() {
    const page = getActivePage();
    const alive = visiblePages();
    const trail = [];
    let curr = page;
    let safety = 0;
    while (curr && safety < 20) {
      trail.unshift(curr);
      curr = curr.parentId ? alive.find((p) => p.id === curr.parentId) : null;
      safety++;
    }
    els.breadcrumb.innerHTML = '';
    trail.forEach((p, idx) => {
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.textContent = '/';
        els.breadcrumb.appendChild(sep);
      }
      const link = document.createElement('span');
      link.className = 'breadcrumb-link';
      link.textContent = (p.icon || '📄') + ' ' + (p.title || 'Unbenannt');
      link.addEventListener('click', () => { state.activePageId = p.id; saveLocalState(); renderAll(); });
      els.breadcrumb.appendChild(link);
    });
  }

  function insertRoutineBlock(pat) {
    const page = getActivePage();
    const last = page.blocks[page.blocks.length - 1];
    const newBlock = { id: uid(), type: pat.block_type || 'todo', content: pat.content, checked: false };
    if (last && last.type === 'p' && (last.content || '').trim() === '') {
      page.blocks[page.blocks.length - 1] = newBlock;
    } else {
      page.blocks.push(newBlock);
    }
    page.updatedAt = Date.now();
    const prev = page.blocks.length >= 2 ? page.blocks[page.blocks.length - 2].content : '';
    triggerLearn(newBlock, page, prev, true);
    queueCloudPageSync(page);
    renderBlocks();
    renderRoutineBar();
  }

  function renderRoutineBar() {
    if (!window.NoteFlowLearner) return;
    const page = getActivePage();
    const lastNonEmpty = [...(page.blocks || [])].reverse().find((b) => (b.content || '').trim().length >= 2);
    const { bucketLabel, nextStep, routines } = window.NoteFlowLearner.getRoutineSuggestions({
      pageTitle: page.title,
      existingBlocks: page.blocks,
      prevContent: lastNonEmpty ? lastNonEmpty.content : '',
      limit: 4
    });

    if (!nextStep && routines.length === 0) {
      els.routineBar.classList.add('hidden');
      return;
    }

    els.routineBar.innerHTML = '';
    els.routineBar.classList.remove('hidden');

    const label = document.createElement('span');
    label.className = 'routine-label';
    label.textContent = '✨ Routinen (' + bucketLabel + '):';
    els.routineBar.appendChild(label);

    if (nextStep) {
      const btn = document.createElement('button');
      btn.className = 'routine-chip next-step';
      btn.textContent = '⏭️ ' + (nextStep.block_type === 'todo' ? '☑ ' : '+ ') + nextStep.content;
      btn.addEventListener('click', () => insertRoutineBlock(nextStep));
      els.routineBar.appendChild(btn);
    }

    routines.forEach((r) => {
      const btn = document.createElement('button');
      btn.className = 'routine-chip';
      btn.textContent = (r.block_type === 'todo' ? '☑ ' : '+ ') + r.content;
      btn.addEventListener('click', () => insertRoutineBlock(r));
      els.routineBar.appendChild(btn);
    });

    if (routines.length >= 2) {
      const allBtn = document.createElement('button');
      allBtn.className = 'routine-chip all-btn';
      allBtn.textContent = '+ Alle einfügen';
      allBtn.addEventListener('click', () => routines.forEach((r) => insertRoutineBlock(r)));
      els.routineBar.appendChild(allBtn);
    }
  }

  function updateAutocompleteForBlock(block, editableEl) {
    if (!window.NoteFlowLearner) return;
    const text = editableEl.textContent || '';
    if (text.startsWith('/') || text.trim().length < 2) {
      hideAutocomplete();
      return;
    }
    const page = getActivePage();
    const match = window.NoteFlowLearner.getAutocomplete(text, { pageTitle: page.title, blockType: block.type });
    if (!match) {
      hideAutocomplete();
      return;
    }
    activeAutocomplete = { blockId: block.id, pattern: match, el: editableEl };
    els.autocompleteText.textContent = match.content;
    positionPopover(els.autocompleteBar, editableEl);
  }

  function applyActiveAutocomplete() {
    if (!activeAutocomplete.pattern || !activeAutocomplete.blockId) return false;
    const page = getActivePage();
    const block = page.blocks.find((b) => b.id === activeAutocomplete.blockId);
    if (!block) return false;
    block.content = activeAutocomplete.pattern.content;
    page.updatedAt = Date.now();
    hideAutocomplete();
    queueCloudPageSync(page);
    renderBlocks();
    focusBlockAtEnd(block.id);
    return true;
  }

  function hideAutocomplete() {
    activeAutocomplete = { blockId: null, pattern: null, el: null };
    els.autocompleteBar.classList.add('hidden');
  }

  function focusBlockAtEnd(blockId) {
    requestAnimationFrame(() => {
      const el = document.querySelector('[data-block-id="' + blockId + '"] .block-editable');
      if (!el) return;
      el.focus();
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    });
  }

  function insertTextAtCursor(text) {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    range.deleteContents();
    const node = document.createTextNode(text);
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function getBlockPlaceholder(type) {
    if (type === 'h1') return 'Überschrift 1';
    if (type === 'h2') return 'Überschrift 2';
    if (type === 'h3') return 'Überschrift 3';
    if (type === 'todo') return 'Aufgabe';
    if (type === 'bullet') return 'Listenpunkt';
    if (type === 'quote') return 'Zitat eingeben...';
    if (type === 'callout') return 'Wichtiger Hinweis...';
    if (type === 'code') return 'Code eingeben...';
    return "Tippe '/' für Befehle...";
  }

  function formatReminderBadge(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '🔔';
    return '🔔 ' + d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) + ' ' +
      d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  }

  function renderBlocks() {
    const page = getActivePage();
    if (!page.blocks || page.blocks.length === 0) {
      page.blocks = [{ id: uid(), type: 'p', content: '', checked: false }];
    }

    els.pageIconBtn.textContent = page.icon || '📄';
    els.pageTitleInput.value = page.title || '';
    els.blocksContainer.innerHTML = '';

    page.blocks.forEach((block, index) => {
      const row = document.createElement('div');
      row.className = 'block-row block-' + block.type + (block.type === 'todo' && block.checked ? ' checked' : '');
      row.dataset.blockId = block.id;

      const controls = document.createElement('div');
      controls.className = 'block-controls';

      const plusBtn = document.createElement('button');
      plusBtn.className = 'block-ctrl-btn';
      plusBtn.title = 'Block darunter hinzufügen';
      plusBtn.textContent = '+';
      plusBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const newBlock = { id: uid(), type: 'p', content: '', checked: false };
        page.blocks.splice(index + 1, 0, newBlock);
        page.updatedAt = Date.now();
        queueCloudPageSync(page);
        renderBlocks();
        const targetRow = document.querySelector('[data-block-id="' + newBlock.id + '"]');
        if (targetRow) { openSlashMenu(newBlock.id, targetRow, ''); focusBlockAtEnd(newBlock.id); }
      });

      const menuBtn = document.createElement('button');
      menuBtn.className = 'block-ctrl-btn';
      menuBtn.title = 'Block-Optionen & Erinnerung';
      menuBtn.textContent = '⋮⋮';
      menuBtn.addEventListener('click', (e) => { e.stopPropagation(); openBlockMenu(block.id, menuBtn); });

      controls.appendChild(plusBtn);
      controls.appendChild(menuBtn);
      row.appendChild(controls);

      const body = document.createElement('div');
      body.className = 'block-body';

      if (block.type === 'divider') {
        const hr = document.createElement('hr');
        hr.className = 'block-hr';
        body.appendChild(hr);
      } else {
        if (block.type === 'todo') {
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.className = 'todo-checkbox';
          cb.checked = !!block.checked;
          cb.addEventListener('change', () => {
            block.checked = cb.checked;
            page.updatedAt = Date.now();
            row.classList.toggle('checked', block.checked);
            if (cb.checked) {
              const prev = index > 0 ? page.blocks[index - 1].content : '';
              triggerLearn(block, page, prev, true);
              renderRoutineBar();
            }
            queueCloudPageSync(page);
          });
          body.appendChild(cb);
        } else if (block.type === 'bullet') {
          const dot = document.createElement('span');
          dot.className = 'bullet-dot';
          dot.textContent = '•';
          body.appendChild(dot);
        } else if (block.type === 'callout') {
          const icon = document.createElement('span');
          icon.className = 'callout-icon';
          icon.textContent = '💡';
          body.appendChild(icon);
        }

        const editable = document.createElement('div');
        editable.className = 'block-editable';
        editable.contentEditable = 'true';
        editable.dataset.placeholder = getBlockPlaceholder(block.type);
        editable.textContent = block.content || '';

        editable.addEventListener('paste', (e) => {
          e.preventDefault();
          const text = (e.clipboardData || window.clipboardData).getData('text/plain');
          insertTextAtCursor(text);
          editable.dispatchEvent(new Event('input'));
        });

        editable.addEventListener('blur', () => {
          setTimeout(() => {
            if (!document.activeElement || !document.activeElement.closest('.autocomplete-bar')) {
              hideAutocomplete();
            }
          }, 180);
          const prev = index > 0 ? page.blocks[index - 1].content : '';
          triggerLearn(block, page, prev);
          renderRoutineBar();
        });

        editable.addEventListener('input', () => {
          const text = editable.textContent || '';
          block.content = text;
          page.updatedAt = Date.now();

          const shortcutMap = [
            { prefix: '# ', type: 'h1' }, { prefix: '## ', type: 'h2' }, { prefix: '### ', type: 'h3' },
            { prefix: '- ', type: 'bullet' }, { prefix: '* ', type: 'bullet' },
            { prefix: '[] ', type: 'todo' }, { prefix: '[ ] ', type: 'todo' }, { prefix: '> ', type: 'quote' }
          ];
          for (const sc of shortcutMap) {
            if (text.startsWith(sc.prefix) && block.type === 'p') {
              block.type = sc.type;
              block.content = text.slice(sc.prefix.length);
              queueCloudPageSync(page);
              renderBlocks();
              focusBlockAtEnd(block.id);
              return;
            }
          }

          if (text === '---' && block.type === 'p') {
            block.type = 'divider';
            block.content = '';
            const next = { id: uid(), type: 'p', content: '', checked: false };
            page.blocks.splice(index + 1, 0, next);
            queueCloudPageSync(page);
            renderBlocks();
            focusBlockAtEnd(next.id);
            return;
          }

          queueCloudPageSync(page);

          if (text.startsWith('/') && !text.includes(' ')) {
            hideAutocomplete();
            openSlashMenu(block.id, editable, text.slice(1));
          } else {
            if (slashState.open && slashState.blockId === block.id) closeSlashMenu();
            updateAutocompleteForBlock(block, editable);
          }
        });

        editable.addEventListener('keydown', (e) => {
          if (e.key === 'Tab' && activeAutocomplete.blockId === block.id && activeAutocomplete.pattern) {
            e.preventDefault();
            applyActiveAutocomplete();
            return;
          }

          if (slashState.open && slashState.blockId === block.id) {
            const filtered = getFilteredSlashItems();
            if (e.key === 'ArrowDown') { e.preventDefault(); slashState.selectedIndex = (slashState.selectedIndex + 1) % Math.max(1, filtered.length); renderSlashMenuItems(); return; }
            if (e.key === 'ArrowUp') { e.preventDefault(); slashState.selectedIndex = (slashState.selectedIndex - 1 + filtered.length) % Math.max(1, filtered.length); renderSlashMenuItems(); return; }
            if (e.key === 'Enter' && filtered.length > 0) { e.preventDefault(); applySlashItem(filtered[slashState.selectedIndex].type); return; }
            if (e.key === 'Escape') { e.preventDefault(); closeSlashMenu(); return; }
          }

          if (e.key === 'Enter') {
            if (e.shiftKey || (block.type === 'code' && !e.ctrlKey && !e.metaKey)) {
              e.preventDefault();
              insertTextAtCursor('\n');
              editable.dispatchEvent(new Event('input'));
              return;
            }
            e.preventDefault();
            hideAutocomplete();
            const prev = index > 0 ? page.blocks[index - 1].content : '';
            triggerLearn(block, page, prev);

            if ((block.type === 'bullet' || block.type === 'todo') && block.content.trim() === '') {
              block.type = 'p';
              page.updatedAt = Date.now();
              queueCloudPageSync(page);
              renderBlocks();
              renderRoutineBar();
              focusBlockAtEnd(block.id);
              return;
            }
            const nextType = (block.type === 'bullet' || block.type === 'todo') ? block.type : 'p';
            const nextBlock = { id: uid(), type: nextType, content: '', checked: false };
            page.blocks.splice(index + 1, 0, nextBlock);
            page.updatedAt = Date.now();
            queueCloudPageSync(page);
            renderBlocks();
            renderRoutineBar();
            focusBlockAtEnd(nextBlock.id);
          } else if (e.key === 'Backspace' && (editable.textContent || '') === '') {
            e.preventDefault();
            hideAutocomplete();
            if (block.type !== 'p') {
              block.type = 'p';
              page.updatedAt = Date.now();
              queueCloudPageSync(page);
              renderBlocks();
              focusBlockAtEnd(block.id);
              return;
            }
            if (page.blocks.length > 1) {
              const prevBlock = page.blocks[index - 1];
              page.blocks.splice(index, 1);
              page.updatedAt = Date.now();
              queueCloudPageSync(page);
              renderBlocks();
              if (prevBlock) focusBlockAtEnd(prevBlock.id);
            }
          }
        });

        body.appendChild(editable);

        const activeRem = reminders.find((r) => r.block_id === block.id && !r.sent);
        if (activeRem) {
          const remBtn = document.createElement('button');
          remBtn.className = 'reminder-pill';
          remBtn.textContent = formatReminderBadge(activeRem.remind_at);
          remBtn.addEventListener('click', () => openReminderModal(block.id));
          body.appendChild(remBtn);
        }
      }

      row.appendChild(body);
      els.blocksContainer.appendChild(row);
    });
  }

  function getFilteredSlashItems() {
    const q = (slashState.query || '').toLowerCase();
    return BLOCK_TYPES.filter((item) =>
      item.label.toLowerCase().includes(q) || item.type.toLowerCase().includes(q) || item.hint.toLowerCase().includes(q)
    );
  }

  function renderSlashMenuItems() {
    const items = getFilteredSlashItems();
    els.slashMenu.innerHTML = '';
    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'popover-item';
      empty.textContent = 'Kein Block gefunden';
      els.slashMenu.appendChild(empty);
      return;
    }
    items.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.className = 'popover-item' + (idx === slashState.selectedIndex ? ' selected' : '');
      const icon = document.createElement('span');
      icon.className = 'popover-icon';
      icon.textContent = item.icon;
      const textWrap = document.createElement('div');
      const title = document.createElement('div');
      title.textContent = item.label;
      const hint = document.createElement('div');
      hint.style.fontSize = '11.5px';
      hint.style.color = 'var(--text-muted)';
      hint.textContent = item.hint;
      textWrap.appendChild(title);
      textWrap.appendChild(hint);
      btn.appendChild(icon);
      btn.appendChild(textWrap);
      btn.addEventListener('click', (e) => { e.stopPropagation(); applySlashItem(item.type); });
      els.slashMenu.appendChild(btn);
    });
  }

  function positionPopover(popoverEl, anchorEl) {
    const rect = anchorEl.getBoundingClientRect();
    popoverEl.classList.remove('hidden');
    const menuRect = popoverEl.getBoundingClientRect();
    let top = rect.bottom + 6;
    let left = rect.left;
    if (top + menuRect.height > window.innerHeight - 12) top = Math.max(12, rect.top - menuRect.height - 6);
    if (left + menuRect.width > window.innerWidth - 12) left = Math.max(12, window.innerWidth - menuRect.width - 12);
    popoverEl.style.top = top + 'px';
    popoverEl.style.left = left + 'px';
  }

  function openSlashMenu(blockId, anchorEl, query) {
    slashState = { open: true, blockId, query, selectedIndex: 0 };
    renderSlashMenuItems();
    positionPopover(els.slashMenu, anchorEl);
  }

  function closeSlashMenu() { slashState.open = false; els.slashMenu.classList.add('hidden'); }

  function applySlashItem(newType) {
    const page = getActivePage();
    const idx = page.blocks.findIndex((b) => b.id === slashState.blockId);
    if (idx === -1) return closeSlashMenu();
    const block = page.blocks[idx];
    block.type = newType;
    if (block.content.startsWith('/')) block.content = '';
    page.updatedAt = Date.now();
    if (newType === 'divider') {
      block.content = '';
      const next = { id: uid(), type: 'p', content: '', checked: false };
      page.blocks.splice(idx + 1, 0, next);
      closeSlashMenu();
      queueCloudPageSync(page);
      renderBlocks();
      focusBlockAtEnd(next.id);
      return;
    }
    closeSlashMenu();
    queueCloudPageSync(page);
    renderBlocks();
    focusBlockAtEnd(block.id);
  }

  function openBlockMenu(blockId, anchorEl) {
    closeAllPopovers();
    els.blockMenu.innerHTML = '';
    const page = getActivePage();
    const idx = page.blocks.findIndex((b) => b.id === blockId);
    if (idx === -1) return;

    const actions = [
      { label: 'Erinnerung planen', icon: '🔔', fn: () => openReminderModal(blockId) },
      {
        label: 'Nach oben', icon: '↑', disabled: idx === 0,
        fn: () => { const [item] = page.blocks.splice(idx, 1); page.blocks.splice(idx - 1, 0, item); page.updatedAt = Date.now(); queueCloudPageSync(page); renderBlocks(); }
      },
      {
        label: 'Nach unten', icon: '↓', disabled: idx === page.blocks.length - 1,
        fn: () => { const [item] = page.blocks.splice(idx, 1); page.blocks.splice(idx + 1, 0, item); page.updatedAt = Date.now(); queueCloudPageSync(page); renderBlocks(); }
      },
      {
        label: 'Duplizieren', icon: '❐',
        fn: () => { const copy = { ...page.blocks[idx], id: uid() }; page.blocks.splice(idx + 1, 0, copy); page.updatedAt = Date.now(); queueCloudPageSync(page); renderBlocks(); }
      },
      {
        label: 'Löschen', icon: '🗑', danger: true,
        fn: () => {
          if (page.blocks.length === 1) page.blocks[0] = { id: uid(), type: 'p', content: '', checked: false };
          else page.blocks.splice(idx, 1);
          page.updatedAt = Date.now(); queueCloudPageSync(page); renderBlocks();
        }
      }
    ];

    actions.forEach((act) => {
      if (act.disabled) return;
      const btn = document.createElement('button');
      btn.className = 'popover-item' + (act.danger ? ' danger' : '');
      const ic = document.createElement('span'); ic.className = 'popover-icon'; ic.textContent = act.icon;
      const lb = document.createElement('span'); lb.textContent = act.label;
      btn.appendChild(ic); btn.appendChild(lb);
      btn.addEventListener('click', (e) => { e.stopPropagation(); closeAllPopovers(); act.fn(); });
      els.blockMenu.appendChild(btn);
    });
    positionPopover(els.blockMenu, anchorEl);
  }

  function toLocalInputValue(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + 'T' + pad(date.getHours()) + ':' + pad(date.getMinutes());
  }

  function openReminderModal(blockId) {
    if (!currentUser) {
      alert('Bitte verbinde zuerst unten links "Cloud-Sync verbinden", damit Erinnerungen auf deinem iPhone & PC ankommen.');
      openAuthModal();
      return;
    }
    const page = getActivePage();
    const block = page.blocks.find((b) => b.id === blockId);
    if (!block) return;
    activeReminderBlockId = blockId;
    els.reminderBlockPreview.textContent = (block.content || 'Leere Aufgabe');
    const existing = reminders.find((r) => r.block_id === blockId && !r.sent);
    if (existing) {
      els.reminderDatetime.value = toLocalInputValue(new Date(existing.remind_at));
      els.reminderDeleteBtn.classList.remove('hidden');
    } else {
      const def = new Date(Date.now() + 60 * 60 * 1000);
      els.reminderDatetime.value = toLocalInputValue(def);
      els.reminderDeleteBtn.classList.add('hidden');
    }
    els.reminderModal.classList.remove('hidden');
  }

  function closeReminderModal() { activeReminderBlockId = null; els.reminderModal.classList.add('hidden'); }

  async function saveReminder() {
    if (!sb || !currentUser || !activeReminderBlockId) return;
    const dtVal = els.reminderDatetime.value;
    if (!dtVal) return;
    const page = getActivePage();
    const block = page.blocks.find((b) => b.id === activeReminderBlockId);
    if (!block) return;

    const existing = reminders.find((r) => r.block_id === block.id && !r.sent);
    const remObj = {
      id: existing ? existing.id : 'rem_' + uid(),
      user_id: currentUser.id,
      page_id: page.id,
      block_id: block.id,
      title: page.title || 'NoteFlow',
      body: block.content || 'Erinnerung',
      remind_at: new Date(dtVal).toISOString(),
      sent: false
    };

    const { error } = await sb.from('noteflow_reminders').upsert(remObj);
    if (error) { alert('Fehler beim Speichern der Erinnerung: ' + error.message); return; }
    if (existing) Object.assign(existing, remObj);
    else reminders.push(remObj);
    saveLocalState();
    closeReminderModal();
    renderBlocks();
  }

  async function deleteReminder() {
    if (!sb || !currentUser || !activeReminderBlockId) return;
    const existing = reminders.find((r) => r.block_id === activeReminderBlockId && !r.sent);
    if (existing) {
      await sb.from('noteflow_reminders').delete().eq('id', existing.id);
      reminders = reminders.filter((r) => r.id !== existing.id);
      saveLocalState();
    }
    closeReminderModal();
    renderBlocks();
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
  }

  async function enablePushNotifications() {
    if (!currentUser || !sb) {
      alert('Bitte melde dich zuerst unter "Cloud-Sync verbinden" an.');
      openAuthModal();
      return;
    }
    if (!cfg.VAPID_PUBLIC_KEY || cfg.VAPID_PUBLIC_KEY.includes('DEIN_')) {
      alert('Bitte trage zuerst deinen VAPID Public Key unter "Cloud-Sync verbinden → Server-Verbindung" ein.');
      openAuthModal();
      return;
    }
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      alert('Auf dem iPhone muss die App zuerst über Safari (Teilen → Zum Home-Bildschirm) installiert und über das Home-Screen-Icon gestartet werden!');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      alert('Benachrichtigungen wurden nicht erlaubt.');
      return;
    }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(cfg.VAPID_PUBLIC_KEY)
      });
    }
    const subJson = sub.toJSON();
    const { error } = await sb.from('noteflow_subscriptions').upsert({
      user_id: currentUser.id,
      endpoint: subJson.endpoint,
      subscription: subJson,
      device_label: navigator.userAgent.slice(0, 60),
      updated_at: new Date().toISOString()
    }, { onConflict: 'endpoint' });

    if (error) { alert('Push-Abo konnte nicht gespeichert werden: ' + error.message); return; }
    els.pushBtnLabel.textContent = 'Push aktiv ✓';
    alert('Push-Nachrichten sind auf diesem Gerät aktiviert!');
  }

  function updateAuthUI() {
    if (currentUser) {
      els.authBtn.classList.add('connected');
      els.authBtnLabel.textContent = 'Sync aktiv (' + (currentUser.email || '').split('@')[0] + ')';
      els.authFormArea.classList.add('hidden');
      els.authLoggedArea.classList.remove('hidden');
      els.authUserEmail.textContent = currentUser.email;
    } else {
      els.authBtn.classList.remove('connected');
      els.authBtnLabel.textContent = 'Cloud-Sync verbinden';
      els.authFormArea.classList.remove('hidden');
      els.authLoggedArea.classList.add('hidden');
    }
  }

  function openAuthModal() {
    els.authMsg.textContent = '';
    els.cfgUrl.value = cfg.SUPABASE_URL || '';
    els.cfgKey.value = cfg.SUPABASE_ANON_KEY || '';
    els.cfgVapid.value = cfg.VAPID_PUBLIC_KEY || '';
    els.cloudConfigDetails.open = !isSupabaseConfigured;
    if (!isSupabaseConfigured) {
      els.authMsg.textContent = 'Trage oben unter "Server-Verbindung" deine URL & Keys ein (wird nur lokal gespeichert).';
    }
    updateAuthUI();
    els.authModal.classList.remove('hidden');
  }

  function openEmojiMenu() {
    closeAllPopovers();
    els.emojiMenu.innerHTML = '';
    EMOJIS.forEach((emoji) => {
      const btn = document.createElement('button');
      btn.className = 'emoji-btn';
      btn.textContent = emoji;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const page = getActivePage();
        page.icon = emoji;
        page.updatedAt = Date.now();
        queueCloudPageSync(page);
        renderAll();
        closeAllPopovers();
      });
      els.emojiMenu.appendChild(btn);
    });
    positionPopover(els.emojiMenu, els.pageIconBtn);
  }

  function closeAllPopovers() {
    closeSlashMenu();
    els.blockMenu.classList.add('hidden');
    els.emojiMenu.classList.add('hidden');
  }

  function openSearchModal() {
    els.searchModal.classList.remove('hidden');
    els.searchInput.value = '';
    renderSearchResults('');
    els.searchInput.focus();
  }

  function renderSearchResults(query) {
    const q = query.trim().toLowerCase();
    els.searchResults.innerHTML = '';
    const matches = visiblePages().filter((p) => {
      const titleMatch = (p.title || '').toLowerCase().includes(q);
      const blockMatch = (p.blocks || []).some((b) => (b.content || '').toLowerCase().includes(q));
      return !q || titleMatch || blockMatch;
    });
    if (matches.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'search-result-item';
      empty.textContent = 'Keine Treffer gefunden.';
      els.searchResults.appendChild(empty);
      return;
    }
    matches.forEach((p) => {
      const btn = document.createElement('button');
      btn.className = 'search-result-item';
      const title = document.createElement('div'); title.textContent = (p.icon || '📄') + ' ' + (p.title || 'Unbenannt');
      const sub = document.createElement('div'); sub.className = 'search-result-sub';
      sub.textContent = (p.blocks || []).map((b) => b.content).filter(Boolean).join(' · ') || 'Leere Seite';
      btn.appendChild(title); btn.appendChild(sub);
      btn.addEventListener('click', () => { state.activePageId = p.id; saveLocalState(); renderAll(); els.searchModal.classList.add('hidden'); setSidebarOpenMobile(false); });
      els.searchResults.appendChild(btn);
    });
  }

  function renderAll() {
    applyTheme();
    updateAuthUI();
    renderPageTree();
    renderBreadcrumb();
    renderRoutineBar();
    renderBlocks();
  }

  els.toggleSidebarBtn.addEventListener('click', () => {
    const isCollapsed = els.sidebar.classList.toggle('collapsed');
    if (window.innerWidth <= 768) els.sidebarBackdrop.classList.toggle('visible', !isCollapsed);
  });
  els.closeSidebarBtn.addEventListener('click', () => setSidebarOpenMobile(false));
  els.sidebarBackdrop.addEventListener('click', () => setSidebarOpenMobile(false));
  els.newRootPageBtn.addEventListener('click', () => createPage(null));
  els.openSearchBtn.addEventListener('click', openSearchModal);
  els.searchInput.addEventListener('input', () => renderSearchResults(els.searchInput.value));
  els.searchModal.addEventListener('click', (e) => { if (e.target === els.searchModal) els.searchModal.classList.add('hidden'); });

  els.authBtn.addEventListener('click', openAuthModal);
  els.authModal.addEventListener('click', (e) => { if (e.target === els.authModal) els.authModal.classList.add('hidden'); });
  els.enablePushBtn.addEventListener('click', enablePushNotifications);
  els.autocompleteApplyBtn.addEventListener('mousedown', (e) => { e.preventDefault(); applyActiveAutocomplete(); });

  els.cfgSaveBtn.addEventListener('click', () => {
    const nextCfg = {
      SUPABASE_URL: els.cfgUrl.value.trim().replace(/\/+$/, ''),
      SUPABASE_ANON_KEY: els.cfgKey.value.trim(),
      VAPID_PUBLIC_KEY: els.cfgVapid.value.trim()
    };
    if (!nextCfg.SUPABASE_URL || !nextCfg.SUPABASE_ANON_KEY) {
      els.authMsg.textContent = 'Bitte mindestens Project URL und Publishable Key angeben.';
      return;
    }
    localStorage.setItem('noteflow_cloud_config', JSON.stringify(nextCfg));
    window.NOTEFLOW_CONFIG = nextCfg;
    initSupabaseClient();
    els.cloudConfigDetails.open = false;
    els.authMsg.textContent = 'Verbindung lokal gespeichert! Jetzt anmelden oder registrieren.';
  });

  els.cfgCopyBtn.addEventListener('click', async () => {
    const payload = JSON.stringify({
      SUPABASE_URL: els.cfgUrl.value.trim(),
      SUPABASE_ANON_KEY: els.cfgKey.value.trim(),
      VAPID_PUBLIC_KEY: els.cfgVapid.value.trim()
    });
    try {
      await navigator.clipboard.writeText(payload);
      els.authMsg.textContent = 'Setup-Code kopiert! Schick ihn dir aufs iPhone und klick dort auf "Setup-Code einfügen".';
    } catch (e) {
      prompt('Setup-Code kopieren:', payload);
    }
  });

  els.cfgPasteBtn.addEventListener('click', () => {
    const raw = prompt('Füge hier den Setup-Code ein:');
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw.trim());
      if (parsed.SUPABASE_URL) els.cfgUrl.value = parsed.SUPABASE_URL;
      if (parsed.SUPABASE_ANON_KEY) els.cfgKey.value = parsed.SUPABASE_ANON_KEY;
      if (parsed.VAPID_PUBLIC_KEY) els.cfgVapid.value = parsed.VAPID_PUBLIC_KEY;
      els.cfgSaveBtn.click();
    } catch (e) {
      els.authMsg.textContent = 'Ungültiger Setup-Code.';
    }
  });

  els.authLoginBtn.addEventListener('click', async () => {
    if (!sb) { els.authMsg.textContent = 'Bitte zuerst oben die Server-Verbindung speichern.'; return; }
    els.authMsg.textContent = 'Melde an...';
    const { data, error } = await sb.auth.signInWithPassword({ email: els.authEmail.value.trim(), password: els.authPassword.value });
    if (error) { els.authMsg.textContent = error.message; return; }
    currentUser = data.user;
    els.authModal.classList.add('hidden');
    await pullFromCloud();
    subscribeRealtime();
  });

  els.authSignupBtn.addEventListener('click', async () => {
    if (!sb) { els.authMsg.textContent = 'Bitte zuerst oben die Server-Verbindung speichern.'; return; }
    els.authMsg.textContent = 'Erstelle Konto...';
    const { data, error } = await sb.auth.signUp({ email: els.authEmail.value.trim(), password: els.authPassword.value });
    if (error) { els.authMsg.textContent = error.message; return; }
    if (data.session) {
      currentUser = data.user;
      els.authModal.classList.add('hidden');
      await pullFromCloud();
      subscribeRealtime();
    } else {
      els.authMsg.textContent = 'Konto erstellt! Bitte prüfe ggf. deine E-Mails oder klicke auf Anmelden.';
    }
  });

  els.authSyncNowBtn.addEventListener('click', async () => { await pullFromCloud(); els.authModal.classList.add('hidden'); });
  els.authLogoutBtn.addEventListener('click', async () => {
    if (sb) await sb.auth.signOut();
    currentUser = null;
    updateAuthUI();
    els.authModal.classList.add('hidden');
  });

  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      let target = new Date();
      if (btn.dataset.mins) {
        target = new Date(Date.now() + Number(btn.dataset.mins) * 60000);
      } else if (btn.dataset.preset === 'tonight') {
        target.setHours(18, 0, 0, 0);
        if (target.getTime() <= Date.now()) target.setDate(target.getDate() + 1);
      } else if (btn.dataset.preset === 'tomorrow') {
        target.setDate(target.getDate() + 1);
        target.setHours(9, 0, 0, 0);
      }
      els.reminderDatetime.value = toLocalInputValue(target);
    });
  });

  els.reminderSaveBtn.addEventListener('click', saveReminder);
  els.reminderDeleteBtn.addEventListener('click', deleteReminder);
  els.reminderCancelBtn.addEventListener('click', closeReminderModal);
  els.reminderModal.addEventListener('click', (e) => { if (e.target === els.reminderModal) closeReminderModal(); });

  els.toggleThemeBtn.addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    saveLocalState();
    applyTheme();
  });

  els.pageTitleInput.addEventListener('input', () => {
    const page = getActivePage();
    page.title = els.pageTitleInput.value;
    page.updatedAt = Date.now();
    queueCloudPageSync(page);
    renderPageTree();
    renderBreadcrumb();
    renderRoutineBar();
  });

  els.pageTitleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const page = getActivePage();
      if (page.blocks.length > 0) focusBlockAtEnd(page.blocks[0].id);
    }
  });

  els.pageIconBtn.addEventListener('click', (e) => { e.stopPropagation(); openEmojiMenu(); });

  els.addBlockBottomBtn.addEventListener('click', () => {
    const page = getActivePage();
    const newBlock = { id: uid(), type: 'p', content: '', checked: false };
    page.blocks.push(newBlock);
    page.updatedAt = Date.now();
    queueCloudPageSync(page);
    renderBlocks();
    focusBlockAtEnd(newBlock.id);
  });

  els.exportBtn.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'noteflow-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    URL.revokeObjectURL(url);
  });

  els.importBtn.addEventListener('click', () => els.importFile.click());
  els.importFile.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(reader.result);
        if (imported && Array.isArray(imported.pages) && imported.pages.length > 0) {
          state = imported;
          saveLocalState();
          renderAll();
          if (currentUser) pullFromCloud();
          alert('Backup erfolgreich wiederhergestellt!');
        } else alert('Ungültige Backup-Datei.');
      } catch (err) { alert('Fehler beim Lesen der Datei.'); }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.popover-menu')) closeAllPopovers();
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (els.searchModal.classList.contains('hidden')) openSearchModal();
      else els.searchModal.classList.add('hidden');
    } else if (e.key === 'Escape') {
      closeAllPopovers();
      hideAutocomplete();
      els.searchModal.classList.add('hidden');
      els.authModal.classList.add('hidden');
      closeReminderModal();
    }
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    els.installPwaBtn.classList.remove('hidden');
  });

  els.installPwaBtn.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    els.installPwaBtn.classList.add('hidden');
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', async () => {
      const reg = await navigator.serviceWorker.register('./sw.js').catch(() => null);
      if (reg && 'PushManager' in window) {
        const sub = await reg.pushManager.getSubscription().catch(() => null);
        if (sub) els.pushBtnLabel.textContent = 'Push aktiv ✓';
      }
    });
  }

  async function initApp() {
    const params = new URLSearchParams(window.location.search);
    const linkedPage = params.get('page');
    if (linkedPage && visiblePages().some((p) => p.id === linkedPage)) {
      state.activePageId = linkedPage;
    }

    if (window.innerWidth <= 768) els.sidebar.classList.add('collapsed');
    if (window.NoteFlowLearner) {
      window.NoteFlowLearner.learnFromWorkspace(visiblePages());
    }

    renderAll();

    if (sb) {
      const { data } = await sb.auth.getSession();
      if (data && data.session && data.session.user) {
        currentUser = data.session.user;
        updateAuthUI();
        await pullFromCloud();
        subscribeRealtime();
      }
    }
  }

  initApp();
})();
