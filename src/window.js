const { invoke } = window.__TAURI__.core;

const WindowControl = {
  collapsed: true,
  collapseTimer: null,
  expandedWidth: 280,
  collapseDelay: 300,
  screenHeight: 1080,

  async init(config) {
    this.expandedWidth = config.expandWidth || 280;
    this.collapseDelay = config.collapseDelay || 300;
    try {
      const [, h] = await invoke('get_work_area');
      this.screenHeight = h;
    } catch {
      this.screenHeight = window.screen.availHeight;
    }
  },

  async expand(width) {
    if (!this.collapsed) return;
    this.collapsed = false;
    clearTimeout(this.collapseTimer);

    const w = Math.min(Math.max(width || this.expandedWidth, 280), 600);
    await invoke('set_window_rect', { width: w, height: this.screenHeight });
    document.body.classList.add('expanded');
    document.body.classList.remove('collapsed');
  },

  async collapse() {
    if (this.collapsed) return;
    this.collapsed = true;

    await invoke('set_window_rect', { width: 4, height: this.screenHeight });
    document.body.classList.add('collapsed');
    document.body.classList.remove('expanded');
  },

  scheduleCollapse() {
    clearTimeout(this.collapseTimer);
    this.collapseTimer = setTimeout(() => {
      // Don't collapse if user is editing
      const active = document.activeElement;
      if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;
      this.collapse();
    }, this.collapseDelay);
  },

  cancelCollapse() {
    clearTimeout(this.collapseTimer);
  },

  calculateWidth(tasks) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = '12px "Segoe UI", sans-serif';

    let maxWidth = 0;
    for (const task of tasks) {
      const w = ctx.measureText(task.title).width;
      if (w > maxWidth) maxWidth = w;
    }

    const needed = 50 + 20 + maxWidth + 20;
    return Math.min(Math.max(needed, 280), 600);
  },
};

export default WindowControl;
