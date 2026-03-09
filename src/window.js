const { getCurrentWindow } = window.__TAURI__.window;

const WindowControl = {
  collapsed: true,
  collapseTimer: null,
  expandedWidth: 280,
  collapseDelay: 300,
  screenHeight: 1080,
  appWindow: null,

  async init(config) {
    this.appWindow = getCurrentWindow();
    this.expandedWidth = config.expandWidth || 280;
    this.collapseDelay = config.collapseDelay || 300;

    // Get screen height from screen API
    this.screenHeight = window.screen.height;
  },

  async expand(width) {
    if (!this.collapsed) return;
    this.collapsed = false;
    clearTimeout(this.collapseTimer);

    const w = Math.min(Math.max(width || this.expandedWidth, 280), 500);
    await this.appWindow.setSize(new window.__TAURI__.window.LogicalSize(w, this.screenHeight));
    await this.appWindow.setPosition(new window.__TAURI__.window.LogicalPosition(0, 0));
    document.body.classList.add('expanded');
    document.body.classList.remove('collapsed');
  },

  async collapse() {
    if (this.collapsed) return;
    this.collapsed = true;

    await this.appWindow.setSize(new window.__TAURI__.window.LogicalSize(4, this.screenHeight));
    await this.appWindow.setPosition(new window.__TAURI__.window.LogicalPosition(0, 0));
    document.body.classList.add('collapsed');
    document.body.classList.remove('expanded');
  },

  scheduleCollapse() {
    clearTimeout(this.collapseTimer);
    this.collapseTimer = setTimeout(() => this.collapse(), this.collapseDelay);
  },

  cancelCollapse() {
    clearTimeout(this.collapseTimer);
  },

  calculateWidth(tasks) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = '14px "Segoe UI", sans-serif';

    let maxWidth = 0;
    for (const task of tasks) {
      const w = ctx.measureText(task.title).width;
      if (w > maxWidth) maxWidth = w;
    }

    // time label (60px) + padding (40px) + task text + right padding (30px)
    const needed = 60 + 40 + maxWidth + 30;
    return Math.min(Math.max(needed, 280), 500);
  },
};

export default WindowControl;
