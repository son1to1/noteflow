(() => {
  const STORAGE_KEY = 'noteflow_workspace_v1';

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
          blocks: [
            { id: uid(), type: 'callout', content: 'Dies ist dein offline-fähiger Notion-Workspace. Alles wird lokal im Browser gespeichert und funktioniert auch ohne Internet.', checked: false },
            { id: uid(), type: 'h2', content: 'So funktioniert der Editor', checked: false },
            { id: uid(), type: 'bullet', content: 'Tippe "/" in eine leere Zeile, um den Block-Typ zu wählen.', checked: false },
            { id: uid(), type: 'bullet', content: 'Nutze Kürzel wie "# ", "## ", "- ", "[] ", "> " oder "---" am Zeilenanfang.', checked: false },
            { id: uid(), type: 'bullet', content: 'Drücke Enter für einen neuen Block oder Shift+Enter für einen Zeilenumbruch.', checked: false },
            { id: uid(), type: 'h2', content: 'Erste Aufgaben', checked: false },
            { id: uid(), type: 'todo', content: 'App über das Menü auf Handy oder Desktop installieren', checked: false },
            { id: uid(), type: 'todo', content: 'Erste eigene Seite über "+ Neue Seite" anlegen', checked: false }
          ]
        },
        {
          id: subId,
          title: 'Projektideen',
          icon: '💡',
          parentId: welcomeId,
          expanded: true,
          updatedAt: Date.now(),
          blocks: [
            { id: uid(), type: 'p', content: 'Unterseiten helfen dir, Notizen sauber zu strukturieren.', checked: false },
            { id: uid(), type: 'quote', content: 'Ordnung ist das halbe Denken.', checked: false }
          ]
        }
      ]
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultWorkspace();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.pages) || parsed.pages.length === 0) {
        return createDefaultWorkspace();
      }
      return parsed;
    } catch (e) {
      return createDefaultWorkspace();
    }
  }

  let state = loadState();
  let deferredPrompt = null;
  let slashState = { open: false, blockId: null, query: '', selectedIndex: 0 };
  let blockMenuState = { open: false, blockId: null };

  const els = {
    sidebar: document.getElementById('sidebar'),
    sidebarBackdrop: document.getElementById('sidebar-backdrop'),
    toggleSidebarBtn: document.getElementById('toggle-sidebar-btn'),
    closeSidebarBtn: document.getElementById('close-sidebar-btn'),
    pageTree: document.getElementById('page-tree'),
    newRootPageBtn: document.getElementById('new-root-page-btn'),
    openSearchBtn: document.getElementById('open-search-btn'),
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
    blocksContainer: document.getElementById('blocks-container'),
    addBlockBottomBtn: document.getElementById('add-block-bottom-btn'),
    slashMenu: document.getElementById('slash-menu'),
    blockMenu: document.getElementById('block-menu'),
    emojiMenu: document.getElementById('emoji-menu'),
    searchModal: document.getElementById('search-modal'),
    searchInput: document.getElementById('search-input'),
    searchResults: document.getElementById('search-results')
  };

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    els.saveIndicator.textContent = 'Gespeichert';
  }

  function getActivePage() {
    let page = state.pages.find((p) => p.id === state.activePageId);
    if (!page) {
      page = state.pages[0];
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

  function initMobileSidebar() {
    if (window.innerWidth <= 768) {
      els.sidebar.classList.add('collapsed');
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
      blocks: [{ id: uid(), type: 'p', content: '', checked: false }]
    };
    if (parentId) {
      const parent = state.pages.find((p) => p.id === parentId);
      if (parent) parent.expanded = true;
    }
    state.pages.push(newPage);
    state.activePageId = newPage.id;
    saveState();
    renderAll();
    els.pageTitleInput.focus();
    setSidebarOpenMobile(false);
  }

  function deletePage(pageId) {
    const toDelete = new Set([pageId]);
    let added = true;
    while (added) {
      added = false;
      for (const p of state.pages) {
        if (p.parentId && toDelete.has(p.parentId) && !toDelete.has(p.id)) {
          toDelete.add(p.id);
          added = true;
        }
      }
    }
    state.pages = state.pages.filter((p) => !toDelete.has(p.id));
    if (state.pages.length === 0) {
      state.pages.push({
        id: uid(),
        title: 'Neue Notiz',
        icon: '📄',
        parentId: null,
        expanded: true,
        updatedAt: Date.now(),
        blocks: [{ id: uid(), type: 'p', content: '', checked: false }]
      });
    }
    if (toDelete.has(state.activePageId)) {
      state.activePageId = state.pages[0].id;
    }
    saveState();
    renderAll();
  }

  function renderPageTree() {
    els.pageTree.innerHTML = '';

    function buildBranch(parentId, depth) {
      const children = state.pages.filter((p) => p.parentId === parentId);
      for (const page of children) {
        const hasChildren = state.pages.some((p) => p.parentId === page.id);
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
            saveState();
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
        addSubBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          createPage(page.id);
        });

        const delBtn = document.createElement('button');
        delBtn.className = 'tree-mini-btn danger';
        delBtn.title = 'Seite löschen';
        delBtn.textContent = '×';
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (confirm('Seite "' + (page.title || 'Unbenannt') + '" wirklich löschen?')) {
            deletePage(page.id);
          }
        });

        actions.appendChild(addSubBtn);
        actions.appendChild(delBtn);

        row.appendChild(toggleBtn);
        row.appendChild(iconSpan);
        row.appendChild(titleSpan);
        row.appendChild(actions);

        row.addEventListener('click', () => {
          state.activePageId = page.id;
          saveState();
          renderAll();
          setSidebarOpenMobile(false);
        });

        els.pageTree.appendChild(row);

        if (hasChildren && page.expanded) {
          buildBranch(page.id, depth + 1);
        }
      }
    }

    buildBranch(null, 0);
  }

  function renderBreadcrumb() {
    const page = getActivePage();
    const trail = [];
    let curr = page;
    let safety = 0;
    while (curr && safety < 20) {
      trail.unshift(curr);
      curr = curr.parentId ? state.pages.find((p) => p.id === curr.parentId) : null;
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
      link.addEventListener('click', () => {
        state.activePageId = p.id;
        saveState();
        renderAll();
      });
      els.breadcrumb.appendChild(link);
    });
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
        saveState();
        renderBlocks();
        const targetRow = document.querySelector('[data-block-id="' + newBlock.id + '"]');
        if (targetRow) {
          openSlashMenu(newBlock.id, targetRow, '');
          focusBlockAtEnd(newBlock.id);
        }
      });

      const menuBtn = document.createElement('button');
      menuBtn.className = 'block-ctrl-btn';
      menuBtn.title = 'Block-Optionen';
      menuBtn.textContent = '⋮⋮';
      menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openBlockMenu(block.id, menuBtn);
      });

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
            row.classList.toggle('checked', block.checked);
            saveState();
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

        editable.addEventListener('input', () => {
          const text = editable.textContent || '';
          block.content = text;
          page.updatedAt = Date.now();

          const shortcutMap = [
            { prefix: '# ', type: 'h1' },
            { prefix: '## ', type: 'h2' },
            { prefix: '### ', type: 'h3' },
            { prefix: '- ', type: 'bullet' },
            { prefix: '* ', type: 'bullet' },
            { prefix: '[] ', type: 'todo' },
            { prefix: '[ ] ', type: 'todo' },
            { prefix: '> ', type: 'quote' }
          ];

          for (const sc of shortcutMap) {
            if (text.startsWith(sc.prefix) && block.type === 'p') {
              block.type = sc.type;
              block.content = text.slice(sc.prefix.length);
              saveState();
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
            saveState();
            renderBlocks();
            focusBlockAtEnd(next.id);
            return;
          }

          saveState();

          if (text.startsWith('/') && !text.includes(' ')) {
            openSlashMenu(block.id, editable, text.slice(1));
          } else if (slashState.open && slashState.blockId === block.id) {
            closeSlashMenu();
          }
        });

        editable.addEventListener('keydown', (e) => {
          if (slashState.open && slashState.blockId === block.id) {
            const filtered = getFilteredSlashItems();
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              slashState.selectedIndex = (slashState.selectedIndex + 1) % Math.max(1, filtered.length);
              renderSlashMenuItems();
              return;
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              slashState.selectedIndex = (slashState.selectedIndex - 1 + filtered.length) % Math.max(1, filtered.length);
              renderSlashMenuItems();
              return;
            }
            if (e.key === 'Enter' && filtered.length > 0) {
              e.preventDefault();
              applySlashItem(filtered[slashState.selectedIndex].type);
              return;
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              closeSlashMenu();
              return;
            }
          }

          if (e.key === 'Enter') {
            if (e.shiftKey || (block.type === 'code' && !e.ctrlKey && !e.metaKey)) {
              e.preventDefault();
              insertTextAtCursor('\n');
              editable.dispatchEvent(new Event('input'));
              return;
            }
            e.preventDefault();
            if ((block.type === 'bullet' || block.type === 'todo') && block.content.trim() === '') {
              block.type = 'p';
              saveState();
              renderBlocks();
              focusBlockAtEnd(block.id);
              return;
            }
            const nextType = (block.type === 'bullet' || block.type === 'todo') ? block.type : 'p';
            const nextBlock = { id: uid(), type: nextType, content: '', checked: false };
            page.blocks.splice(index + 1, 0, nextBlock);
            saveState();
            renderBlocks();
            focusBlockAtEnd(nextBlock.id);
          } else if (e.key === 'Backspace' && (editable.textContent || '') === '') {
            e.preventDefault();
            if (block.type !== 'p') {
              block.type = 'p';
              saveState();
              renderBlocks();
              focusBlockAtEnd(block.id);
              return;
            }
            if (page.blocks.length > 1) {
              const prevBlock = page.blocks[index - 1];
              page.blocks.splice(index, 1);
              saveState();
              renderBlocks();
              if (prevBlock) focusBlockAtEnd(prevBlock.id);
            }
          }
        });

        body.appendChild(editable);
      }

      row.appendChild(body);
      els.blocksContainer.appendChild(row);
    });
  }

  function getFilteredSlashItems() {
    const q = (slashState.query || '').toLowerCase();
    return BLOCK_TYPES.filter((item) =>
      item.label.toLowerCase().includes(q) ||
      item.type.toLowerCase().includes(q) ||
      item.hint.toLowerCase().includes(q)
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
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        applySlashItem(item.type);
      });
      els.slashMenu.appendChild(btn);
    });
  }

  function positionPopover(popoverEl, anchorEl) {
    const rect = anchorEl.getBoundingClientRect();
    popoverEl.classList.remove('hidden');
    const menuRect = popoverEl.getBoundingClientRect();
    let top = rect.bottom + 6;
    let left = rect.left;
    if (top + menuRect.height > window.innerHeight - 12) {
      top = Math.max(12, rect.top - menuRect.height - 6);
    }
    if (left + menuRect.width > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - menuRect.width - 12);
    }
    popoverEl.style.top = top + 'px';
    popoverEl.style.left = left + 'px';
  }

  function openSlashMenu(blockId, anchorEl, query) {
    slashState = { open: true, blockId, query, selectedIndex: 0 };
    renderSlashMenuItems();
    positionPopover(els.slashMenu, anchorEl);
  }

  function closeSlashMenu() {
    slashState.open = false;
    els.slashMenu.classList.add('hidden');
  }

  function applySlashItem(newType) {
    const page = getActivePage();
    const idx = page.blocks.findIndex((b) => b.id === slashState.blockId);
    if (idx === -1) return closeSlashMenu();
    const block = page.blocks[idx];
    block.type = newType;
    if (block.content.startsWith('/')) {
      block.content = '';
    }
    if (newType === 'divider') {
      block.content = '';
      const next = { id: uid(), type: 'p', content: '', checked: false };
      page.blocks.splice(idx + 1, 0, next);
      closeSlashMenu();
      saveState();
      renderBlocks();
      focusBlockAtEnd(next.id);
      return;
    }
    closeSlashMenu();
    saveState();
    renderBlocks();
    focusBlockAtEnd(block.id);
  }

  function openBlockMenu(blockId, anchorEl) {
    closeAllPopovers();
    blockMenuState = { open: true, blockId };
    els.blockMenu.innerHTML = '';
    const page = getActivePage();
    const idx = page.blocks.findIndex((b) => b.id === blockId);
    if (idx === -1) return;

    const actions = [
      {
        label: 'Nach oben',
        icon: '↑',
        disabled: idx === 0,
        fn: () => {
          const [item] = page.blocks.splice(idx, 1);
          page.blocks.splice(idx - 1, 0, item);
          saveState();
          renderBlocks();
        }
      },
      {
        label: 'Nach unten',
        icon: '↓',
        disabled: idx === page.blocks.length - 1,
        fn: () => {
          const [item] = page.blocks.splice(idx, 1);
          page.blocks.splice(idx + 1, 0, item);
          saveState();
          renderBlocks();
        }
      },
      {
        label: 'Duplizieren',
        icon: '❐',
        fn: () => {
          const copy = { ...page.blocks[idx], id: uid() };
          page.blocks.splice(idx + 1, 0, copy);
          saveState();
          renderBlocks();
        }
      },
      {
        label: 'Löschen',
        icon: '🗑',
        danger: true,
        fn: () => {
          if (page.blocks.length === 1) {
            page.blocks[0] = { id: uid(), type: 'p', content: '', checked: false };
          } else {
            page.blocks.splice(idx, 1);
          }
          saveState();
          renderBlocks();
        }
      }
    ];

    actions.forEach((act) => {
      if (act.disabled) return;
      const btn = document.createElement('button');
      btn.className = 'popover-item' + (act.danger ? ' danger' : '');
      const ic = document.createElement('span');
      ic.className = 'popover-icon';
      ic.textContent = act.icon;
      const lb = document.createElement('span');
      lb.textContent = act.label;
      btn.appendChild(ic);
      btn.appendChild(lb);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeAllPopovers();
        act.fn();
      });
      els.blockMenu.appendChild(btn);
    });

    positionPopover(els.blockMenu, anchorEl);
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
        saveState();
        renderAll();
        closeAllPopovers();
      });
      els.emojiMenu.appendChild(btn);
    });
    positionPopover(els.emojiMenu, els.pageIconBtn);
  }

  function closeAllPopovers() {
    closeSlashMenu();
    blockMenuState.open = false;
    els.blockMenu.classList.add('hidden');
    els.emojiMenu.classList.add('hidden');
  }

  function openSearchModal() {
    els.searchModal.classList.remove('hidden');
    els.searchInput.value = '';
    renderSearchResults('');
    els.searchInput.focus();
  }

  function closeSearchModal() {
    els.searchModal.classList.add('hidden');
  }

  function renderSearchResults(query) {
    const q = query.trim().toLowerCase();
    els.searchResults.innerHTML = '';
    const matches = state.pages.filter((p) => {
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
      const title = document.createElement('div');
      title.textContent = (p.icon || '📄') + ' ' + (p.title || 'Unbenannt');
      const sub = document.createElement('div');
      sub.className = 'search-result-sub';
      const snippet = (p.blocks || []).map((b) => b.content).filter(Boolean).join(' · ');
      sub.textContent = snippet || 'Leere Seite';
      btn.appendChild(title);
      btn.appendChild(sub);
      btn.addEventListener('click', () => {
        state.activePageId = p.id;
        saveState();
        renderAll();
        closeSearchModal();
        setSidebarOpenMobile(false);
      });
      els.searchResults.appendChild(btn);
    });
  }

  function renderAll() {
    applyTheme();
    renderPageTree();
    renderBreadcrumb();
    renderBlocks();
  }

  els.toggleSidebarBtn.addEventListener('click', () => {
    const isCollapsed = els.sidebar.classList.toggle('collapsed');
    if (window.innerWidth <= 768) {
      els.sidebarBackdrop.classList.toggle('visible', !isCollapsed);
    }
  });

  els.closeSidebarBtn.addEventListener('click', () => setSidebarOpenMobile(false));
  els.sidebarBackdrop.addEventListener('click', () => setSidebarOpenMobile(false));

  els.newRootPageBtn.addEventListener('click', () => createPage(null));
  els.openSearchBtn.addEventListener('click', openSearchModal);
  els.searchInput.addEventListener('input', () => renderSearchResults(els.searchInput.value));
  els.searchModal.addEventListener('click', (e) => {
    if (e.target === els.searchModal) closeSearchModal();
  });

  els.toggleThemeBtn.addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    saveState();
    applyTheme();
  });

  els.pageTitleInput.addEventListener('input', () => {
    const page = getActivePage();
    page.title = els.pageTitleInput.value;
    page.updatedAt = Date.now();
    saveState();
    renderPageTree();
    renderBreadcrumb();
  });

  els.pageTitleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const page = getActivePage();
      if (page.blocks.length > 0) {
        focusBlockAtEnd(page.blocks[0].id);
      }
    }
  });

  els.pageIconBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openEmojiMenu();
  });

  els.addBlockBottomBtn.addEventListener('click', () => {
    const page = getActivePage();
    const newBlock = { id: uid(), type: 'p', content: '', checked: false };
    page.blocks.push(newBlock);
    saveState();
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
          saveState();
          renderAll();
          alert('Backup erfolgreich wiederhergestellt!');
        } else {
          alert('Ungültige Backup-Datei.');
        }
      } catch (err) {
        alert('Fehler beim Lesen der Datei.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.popover-menu')) {
      closeAllPopovers();
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (els.searchModal.classList.contains('hidden')) {
        openSearchModal();
      } else {
        closeSearchModal();
      }
    } else if (e.key === 'Escape') {
      closeAllPopovers();
      closeSearchModal();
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
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  initMobileSidebar();
  renderAll();
})();