    const CSS = `
      .todo-root{
        /* 纸张色板与纸面墨色：便签是刻意的“纸”，不跟随宿主深浅色 */
        --todo-paper-cream:#fdf6d9;
        --todo-paper-lemon:#fbf0b5;
        --todo-paper-mint:#dcefe1;
        --todo-paper-sky:#dcebf5;
        --todo-paper-rose:#f7dfe3;
        --todo-paper-lilac:#e9e2f4;
        --todo-paper-peach:#fbe4d2;
        --todo-paper-kraft:#e3cba0;
        --todo-paper-gray:#e8e6e1;
        --todo-paper-tea:#e6ebd3;
        --todo-paper-fog:#e2e7ea;
        --todo-ink:#2b271f;
        --todo-ink-soft:#5d5648;
        --todo-ink-faint:#6f6858;
        --todo-danger:#a4443c;
        --todo-paper-line:rgba(120,100,60,.2);
        --todo-paper-line-strong:rgba(120,100,60,.32);
        box-sizing:border-box;position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-height:0;
        overflow:hidden;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);
        font-size:14px;line-height:1.6;container-type:inline-size;color-scheme:light dark;
      }
      .todo-topbar{
        position:relative;z-index:30;flex:none;display:flex;flex-wrap:wrap;align-items:center;
        gap:8px 12px;padding:12px 10px;border-bottom:1px solid var(--dsw-alias-border-l1);
        background:var(--dsw-alias-bg-base);
      }
      .todo-brand{display:flex;align-items:center;gap:8px;margin-right:0;min-width:0}
      .todo-brand h1{margin:0;font-size:18px;line-height:26px;font-weight:600;color:var(--dsw-alias-label-primary);white-space:nowrap}
      .todo-brand .sub{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .todo-tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
      .todo-search-btn{position:relative;box-sizing:border-box;flex:none;display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);cursor:pointer;transition:background-color .12s,color .12s,border-color .12s}
      .todo-search-btn:hover,.todo-search-btn[aria-expanded="true"]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
      .todo-search-btn.has-query{color:var(--dsw-alias-state-business-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 45%,var(--dsw-alias-border-l1))}
      .todo-search-btn.has-query::after{content:"";position:absolute;top:5px;right:5px;width:5px;height:5px;border-radius:50%;background:var(--dsw-alias-state-business-primary)}
      .todo-search-btn svg{width:14px;height:14px}
      .todo-searchbar{position:relative;z-index:29;flex:none;display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);animation:todo-fade .14s ease}
      .todo-search{box-sizing:border-box;position:relative;flex:1;min-width:0;display:flex;align-items:center;gap:8px;height:32px;padding:0 10px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-tertiary);transition:border-color .15s}
      .todo-search-tip{position:absolute;top:calc(100% + 6px);left:0;z-index:70;width:240px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.7;white-space:pre-line;opacity:0;pointer-events:none;transition:opacity .12s}
      .todo-search-tip.show{opacity:1}
      .todo-search:focus-within{border-color:var(--dsw-alias-state-business-primary)}
      .todo-search svg{flex:none;width:14px;height:14px}
      .todo-search input{flex:1;min-width:0;height:100%;padding:0;border:0;outline:none;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px}
      .todo-search input::placeholder{color:var(--dsw-alias-label-tertiary)}
      .todo-search-clear{flex:none;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--dsw-alias-label-tertiary);font-size:14px;line-height:1;cursor:pointer}
      .todo-search-clear:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
      .todo-chips{display:flex;align-items:center;gap:2px;box-sizing:border-box;height:32px;padding:2px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
      .todo-chip{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 8px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:12px;cursor:pointer;white-space:nowrap}
      .todo-chip:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .todo-chip[aria-pressed="true"]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-weight:600}
      .todo-chip .dot{width:6px;height:6px;border-radius:50%;flex:none;background:var(--dsw-alias-state-idle-primary)}      .todo-chip[data-status="active"] .dot{background:var(--dsw-alias-state-business-primary)}
      .todo-chip[data-status="done"] .dot{background:var(--dsw-alias-state-done-primary)}
      .todo-chip[data-status="cancelled"] .dot{background:var(--dsw-alias-label-tertiary)}
      .todo-chip[data-status="recurring"] .dot{background:#d92d20}
      .todo-chip .n{color:var(--dsw-alias-label-tertiary);font-weight:400;font-variant-numeric:tabular-nums}
      .todo-chip-sep{flex:none;align-self:center;width:1px;height:14px;margin:0 5px;background:var(--dsw-alias-border-l3);border-radius:1px}
      .todo-chip-archive[aria-pressed="true"]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-weight:600}
      .todo-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:32px;padding:0 12px;border:1px solid transparent;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;cursor:pointer;transition:background-color .12s}
      .todo-btn:disabled{cursor:not-allowed;opacity:.4}
      .todo-btn.ghost:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
      .todo-btn.primary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);font-weight:600}
      .todo-btn.icon{width:30px;padding:0;border-radius:var(--dsw-radius-sm)}
      .todo-btn.outline{box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l3)}
      .todo-btn.danger{color:var(--dsw-alias-state-error-primary);box-shadow:inset 0 0 0 .5px var(--dsw-alias-state-error-primary)}
      .todo-btn.small{height:28px;padding:0 10px;font-size:12px;border-radius:var(--dsw-radius-sm)}
      @media (hover:hover){
        .todo-btn.primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}
        .todo-btn.ghost:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
        .todo-btn.icon:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
        .todo-btn.danger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-danger)}
      }
      .todo-scroll{position:relative;flex:1;min-height:0;overflow:auto;scrollbar-gutter:stable}
      .todo-board-bg{background-color:light-dark(#EDDAB7,#3e3126);background-image:radial-gradient(ellipse at 100% 100%,light-dark(rgba(70,45,15,.12),rgba(0,0,0,.23)),transparent 72%),radial-gradient(light-dark(rgba(120,84,40,.14),rgba(0,0,0,.28)) 1px,transparent 1.3px),radial-gradient(light-dark(rgba(255,248,228,.30),rgba(255,235,200,.07)) 1px,transparent 1.4px),radial-gradient(light-dark(rgba(146,104,52,.10),rgba(0,0,0,.20)) 1.5px,transparent 2.2px);background-size:150px 345px,22px 22px,34px 34px,47px 47px;background-position:100% 100%,0 0,11px 7px,5px 19px;background-repeat:no-repeat,repeat,repeat,repeat;box-shadow:inset 0 0 46px light-dark(rgba(90,60,25,.10),rgba(0,0,0,.35))}
      .todo-flecks{position:absolute;inset:0;pointer-events:none;z-index:0;opacity:light-dark(.5,.12)}
      .todo-flecks i{position:absolute;display:block}
      .todo-canvas{position:relative;min-width:100%;min-height:100%}
      .todo-notice{margin:8px 20px 0;font-size:12px;line-height:18px;color:var(--dsw-alias-state-success-primary)}
      .todo-error{margin:8px 20px 0;font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary)}
      .todo-wallhint{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);text-align:center;color:var(--dsw-alias-label-tertiary);font-size:13px;line-height:1.9;pointer-events:none}
      .todo-wallhint strong{display:block;color:var(--dsw-alias-label-secondary);font-size:15px;font-weight:500;margin-bottom:2px}
      .todo-statusbar{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:8px 20px;border-top:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-tertiary);font-size:12px;background:var(--dsw-alias-bg-base)}
      .todo-status-hint{color:#9c4030;color:light-dark(#9c4030,#d08770)}
      .todo-statusbar .sep{width:1px;height:12px;background:var(--dsw-alias-border-l1)}
      .todo-statusbar .spacer{flex:1}
      .todo-statusbar .state{font-variant-numeric:tabular-nums;white-space:nowrap}
      .todo-live-dot{box-sizing:border-box;display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 8px;border:1px solid transparent;border-radius:999px;font:inherit;font-size:12px;line-height:20px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
      .todo-live-dot i{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-idle-primary)}
      .todo-live-dot.on i{background:var(--dsw-alias-state-success-primary);box-shadow:0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-success-primary) 24%, transparent)}
      .todo-status-right{display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap}
      .todo-btn.todo-toggle{height:24px;font-size:12px;line-height:20px;padding:0 8px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary)}
      .todo-toggle .dot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-idle-primary)}
      .todo-toggle[data-on="true"] .dot{background:var(--dsw-alias-state-success-primary)}

      /* ---------------- 便签 ---------------- */
      .todo-note{position:absolute;box-sizing:border-box;display:flex;flex-direction:column;width:${NOTE_W}px;height:${NOTE_H}px;padding:14px 15px 11px;border-radius:12px;background:var(--todo-paper, var(--todo-paper-cream));border:1px solid color-mix(in srgb, var(--todo-paper, var(--todo-paper-cream)) 72%, #7a621f);box-shadow:var(--dsw-elevation-panel);color:var(--todo-ink);cursor:pointer;user-select:none;touch-action:none;transition:box-shadow .16s,opacity .2s,background-color .25s,margin-top .16s;animation:todo-note-in .18s cubic-bezier(.2,.8,.2,1)}
      .todo-note.noanim{animation:none}
      .todo-note-badge{position:absolute;bottom:-8px;right:-6px;z-index:2;padding:2px 6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:14px;font-variant-numeric:tabular-nums}
      .todo-note.dragging{cursor:grabbing;z-index:9998;box-shadow:var(--dsw-elevation-prominent)}
      .todo-note.selected{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
      .todo-note:hover{margin-top:-2px;box-shadow:var(--dsw-elevation-prominent)}
      .todo-note.removing{animation:todo-note-out .16s ease forwards;pointer-events:none}
      .todo-note.pulse .todo-tag .dot{animation:todo-dot-pulse .35s ease}
      .todo-note.remote-pulse{box-shadow:0 0 0 2px var(--dsw-alias-state-business-primary),var(--dsw-elevation-prominent)}
      .todo-note-session{flex:none;align-self:flex-start;max-width:100%;margin-top:4px;padding:1px 7px;border:1px solid rgba(47,93,116,.28);border-radius:999px;background:rgba(47,93,116,.08);color:#264e63;font:inherit;font-size:10.5px;line-height:15px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .todo-note-session:hover{background:rgba(47,93,116,.16);border-color:rgba(47,93,116,.5)}
      .todo-session-actions{display:flex;align-items:center;gap:6px;margin-top:4px;flex-wrap:wrap}
      .todo-mini.primary{color:#264e63;border-color:rgba(47,93,116,.3);background:rgba(47,93,116,.08);font-weight:600}
      .todo-mini.primary:hover:not(:disabled){background:rgba(47,93,116,.16)}
      .todo-mini:disabled{opacity:.45;cursor:not-allowed}
      .todo-list-actions{display:inline-flex;align-items:center;gap:4px}
      .todo-list-session{display:inline-flex;align-items:center;margin-left:6px;padding:0 6px;height:18px;border:1px solid var(--dsw-alias-border-l3);border-radius:999px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:10.5px;cursor:pointer;max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:middle}
      .todo-list-session:hover{color:var(--dsw-alias-state-business-primary);border-color:var(--dsw-alias-state-business-primary)}
      .todo-note.quiet{filter:saturate(.55);border-color:color-mix(in srgb, var(--todo-paper, var(--todo-paper-cream)) 45%, #7a621f);box-shadow:none}
      .todo-note.quiet:hover,.todo-note.quiet:focus-visible{box-shadow:var(--dsw-elevation-panel)}
      .todo-note.arranging{transition:left .38s cubic-bezier(.2,.8,.2,1),top .38s cubic-bezier(.2,.8,.2,1),box-shadow .16s,opacity .2s}
      .todo-note-top{display:flex;align-items:center;gap:6px;flex:none;margin-bottom:7px;min-height:20px}
      /* 左缘书签式竖排状态标签 */
      .todo-ribbon{position:absolute;left:-9px;top:26px;box-sizing:border-box;writing-mode:vertical-rl;text-orientation:upright;letter-spacing:2px;padding:8px 4px;border-radius:4px;font-size:11px;line-height:1;font-weight:600;color:#fdf6d9;background:#6f6858;box-shadow:0 1px 3px rgba(0,0,0,.25);pointer-events:none;max-height:132px;overflow:hidden;transition:background-color .25s}
      .todo-ribbon[data-status="active"]{background:#2f5d74}
      .todo-ribbon[data-status="done"]{background:#3f6b45}
      .todo-ribbon[data-status="cancelled"]{background:#7a746a}
      .todo-note.pulse .todo-ribbon{animation:todo-dot-pulse .35s ease}
      .todo-tag{display:inline-flex;align-items:center;gap:5px;height:20px;padding:0 7px;border-radius:999px;background:rgba(255,255,255,.7);border:1px solid rgba(120,100,60,.16);color:var(--todo-ink-soft);font-size:11.5px;line-height:1;white-space:nowrap}
      .todo-tag .dot{width:6px;height:6px;border-radius:50%;background:#8b8476}
      .todo-tag[data-status="active"] .dot{background:#3d7e9c}
      .todo-tag[data-status="done"] .dot{background:#578a5d}
      .todo-tag[data-status="cancelled"] .dot{background:#a7a196}
      .todo-tag[data-status="cancelled"]{text-decoration:line-through}
      .todo-note-title{flex:none;margin:0 0 5px;font-size:15px;line-height:1.35;font-weight:650;letter-spacing:.1px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere;color:var(--todo-ink)}
      .todo-note-body{flex:1;min-height:0;margin:0;padding:0 2px 0 0;font-size:13px;line-height:1.6;color:var(--todo-ink-soft);overflow:hidden;overflow-wrap:anywhere;white-space:pre-wrap;scrollbar-width:none}
      .todo-note-body::-webkit-scrollbar{display:none}
      .todo-note-labels{flex:none;display:flex;gap:4px;overflow:hidden;height:16px;margin-top:4px}
      .todo-label-chip{flex:none;max-width:96px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 6px;border-radius:999px;border:1px solid var(--todo-paper-line);color:var(--todo-ink-faint);font-size:10px;line-height:14px}
      .todo-label-chip.lag{border-color:#a4643c;color:#a4643c;font-weight:600}
      .todo-pin{position:absolute;top:-6px;right:1px;z-index:4;width:18px;height:26px;border:0;background:none;padding:0;cursor:pointer;transform:rotate(30deg);filter:drop-shadow(0 2px 2px rgba(0,0,0,.35))}
      .todo-pin .pin-cap{position:absolute;top:0;left:2px;width:14px;height:9px;border-radius:50%/55%;background:radial-gradient(circle at 32% 28%, #ff9d94, #e3372c 55%, #a01d14 92%)}
      .todo-pin .pin-neck{position:absolute;top:7px;left:6px;width:6px;height:7px;background:linear-gradient(90deg,#8e1a12,#e3372c 45%,#a01d14)}
      .todo-pin .pin-base{position:absolute;top:12px;left:3px;width:12px;height:7px;border-radius:50%/50%;background:radial-gradient(circle at 35% 30%, #f0705f, #c62b1f 60%, #8e1a12)}
      .todo-pin .pin-needle{position:absolute;top:18px;left:8px;width:2px;height:6px;background:linear-gradient(90deg,#8f969e,#dfe4ea 50%,#7d848c);clip-path:polygon(0 0,100% 0,50% 100%)}
      .todo-pin:hover{filter:drop-shadow(0 2px 2px rgba(0,0,0,.35)) brightness(1.12)}
      .todo-tour{position:relative;z-index:1;display:flex;flex-direction:column;gap:8px;align-items:center;max-height:100%;overflow:auto;padding:12px}
      .todo-tour-head{display:flex;align-items:center;gap:8px;width:min(440px,calc(100vw - 48px));color:var(--dsw-alias-label-secondary);font-size:12px}
      .todo-tour-head .grow{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .todo-children{display:flex;flex-direction:column;gap:4px}
      .todo-child-item{display:flex;align-items:center;gap:2px}
      .todo-child-item .todo-child-row{flex:1;min-width:0}
      .todo-child-detach{flex:none;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:4px;background:transparent;color:var(--todo-ink-faint);font:inherit;font-size:13px;line-height:1;cursor:pointer;opacity:0;transition:opacity .12s,background-color .12s,color .12s}
      .todo-child-item:hover .todo-child-detach,.todo-child-item:focus-within .todo-child-detach{opacity:1}
      .todo-child-detach:hover{background:rgba(164,68,60,.12);color:var(--todo-danger)}
      .todo-child-add{display:flex;flex-direction:column;gap:6px;margin-top:6px}
      .todo-child-add input,.todo-child-add select{box-sizing:border-box;width:100%;height:28px;padding:0 7px;border:1px solid rgba(120,100,60,.3);border-radius:7px;background:rgba(120,100,60,.07);color:var(--todo-ink);font:inherit;font-size:12px;outline:none;min-width:0;color-scheme:light}
      .todo-child-add input:focus,.todo-child-add select:focus{border-color:var(--todo-ink-soft);box-shadow:0 0 0 2px rgba(93,86,72,.16)}
      .todo-parent-bar{display:flex;align-items:center;gap:6px;margin:0 28px 2px 0;padding-bottom:6px;border-bottom:1px dashed rgba(120,100,60,.2);font-size:11.5px;color:var(--todo-ink-faint)}
      .todo-parent-jump{flex:1;min-width:0;border:0;background:none;padding:0;color:var(--todo-ink-soft);font:inherit;text-align:left;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .todo-parent-jump:hover{color:var(--todo-ink);text-decoration:underline}
      .todo-child-row{display:flex;align-items:center;gap:7px;border:0;background:none;padding:3px 5px;border-radius:6px;cursor:pointer;color:var(--todo-ink-soft);font:inherit;font-size:12px;text-align:left}
      .todo-child-row:hover{background:rgba(120,100,60,.12)}
      .todo-child-tag{flex:none;box-sizing:border-box;min-width:34px;padding:0 5px;border-radius:4px;font-size:10.5px;line-height:17px;font-weight:600;text-align:center;color:#fdf6d9;background:#6f6858;box-shadow:0 1px 2px rgba(0,0,0,.16);letter-spacing:.3px}
      .todo-child-row[data-status="active"] .todo-child-tag{background:#2f5d74}
      .todo-child-row[data-status="done"] .todo-child-tag{background:#3f6b45}
      .todo-child-row[data-status="cancelled"] .todo-child-tag{background:#7a746a;text-decoration:line-through}
      .todo-child-row .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .todo-child-row[data-status="active"] .t{color:var(--todo-ink);font-weight:600}
      .todo-child-row[data-status="done"] .t{opacity:.82}
      .todo-child-row[data-status="cancelled"] .t{color:var(--todo-ink-faint);text-decoration:line-through}
      .todo-labelrows{display:flex;flex-direction:column;gap:6px}
      .todo-labelrow{display:flex;gap:6px;align-items:center}
      .todo-labelrow input{box-sizing:border-box;height:28px;padding:0 7px;border:1px solid rgba(120,100,60,.3);border-radius:7px;background:rgba(120,100,60,.07);color:var(--todo-ink);font:inherit;font-size:12px;outline:none;min-width:0;color-scheme:light}
      .todo-labelrow .todo-combo.k{flex:0 0 34%}
      .todo-labelrow .todo-combo.v{flex:1}
      .todo-groupselect{box-sizing:border-box;height:32px;padding:0 8px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px}
      .todo-combo{position:relative;min-width:0}
      .todo-combo input{box-sizing:border-box;width:100%;height:28px;padding:0 20px 0 7px;border:1px solid rgba(120,100,60,.3);border-radius:7px;background:rgba(120,100,60,.07);color:var(--todo-ink);font:inherit;font-size:12px;outline:none;color-scheme:light}
      .todo-combo input:focus{border-color:rgba(120,100,60,.55)}
      .todo-combo-arrow{position:absolute;right:5px;top:50%;translate:0 -50%;display:flex;align-items:center;justify-content:center;width:14px;height:14px;border:0;background:none;color:var(--todo-ink-faint);cursor:pointer;padding:0}
      .todo-combo-list{position:absolute;z-index:60;left:0;right:0;top:calc(100% + 3px);max-height:176px;overflow:auto;padding:3px;border:1px solid rgba(120,100,60,.3);border-radius:8px;background:var(--todo-paper, var(--todo-paper-cream));box-shadow:var(--dsw-elevation-prominent)}
      .todo-combo-opt{display:block;width:100%;text-align:left;border:0;background:none;padding:4px 8px;border-radius:5px;color:var(--todo-ink-soft);font:inherit;font-size:12px;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .todo-combo-opt.hi{background:rgba(120,100,60,.14);color:var(--todo-ink)}
      .todo-note-when{flex:none;margin-top:5px;padding-top:4px;border-top:1px dashed rgba(120,100,60,.18);color:var(--todo-ink-faint);font-size:11.5px;line-height:16px;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .todo-note-when.warn{color:var(--todo-danger)}
      .todo-note-when.overdue{color:#8c2b26;font-weight:600}
      .todo-note-when.archive-path{color:var(--todo-ink-soft);font-weight:600}
      .todo-list-when.overdue{color:#8c2b26;font-weight:600}

      /* ---------------- 原地编辑 ---------------- */
      .todo-editor{position:absolute;z-index:9997;box-sizing:border-box;display:flex;flex-direction:column;gap:0;width:min(340px, calc(100% - 16px));padding:13px 14px 11px;border-radius:12px;background:var(--todo-paper, var(--todo-paper-cream));border:1px solid color-mix(in srgb, var(--todo-paper, var(--todo-paper-cream)) 62%, #7a621f);box-shadow:var(--dsw-elevation-prominent);color:var(--todo-ink);cursor:pointer;user-select:none;touch-action:none}
      .todo-editor-body{display:flex;flex-direction:column;gap:10px;flex:1;min-height:0;overflow:auto;scrollbar-width:thin}
      .todo-editor.dragging{cursor:grabbing;z-index:9998}
      .todo-editor.closing{pointer-events:none}
      .todo-collapse{position:absolute;top:8px;right:8px;z-index:2;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--todo-ink-faint);cursor:pointer}
      .todo-collapse:hover{background:rgba(120,100,60,.12);color:var(--todo-ink)}
      .todo-editor input,.todo-editor textarea,.todo-editor select{user-select:text}
      .todo-editor .title,.todo-editor textarea,.todo-textview{animation:todo-fade .15s ease}
      .todo-editor input.title{width:100%;border:0;border-bottom:1px dashed rgba(120,100,60,.3);background:transparent;padding:2px 30px 5px 0;font:inherit;font-size:17px;font-weight:650;color:var(--todo-ink);outline:none}
      .todo-editor input.title:focus{border-bottom-color:var(--todo-ink-soft);box-shadow:0 1px 0 0 var(--todo-ink-soft)}
      .todo-editor input.title::placeholder,.todo-editor textarea::placeholder{color:var(--todo-ink-faint);font-weight:400}
      .todo-editor textarea{box-sizing:border-box;width:100%;min-height:64px;max-height:240px;resize:none;border:1px solid transparent;border-radius:6px;background:transparent;padding:4px 6px;font:inherit;font-size:13px;line-height:1.6;color:var(--todo-ink-soft);outline:none;overflow-y:auto}
      .todo-editor textarea:focus{border-color:rgba(93,86,72,.3);background:rgba(120,100,60,.04);box-shadow:inset 0 0 0 1px rgba(93,86,72,.1)}
      .todo-editor-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .todo-editor-row .label{font-size:11px;color:var(--todo-ink-faint);white-space:nowrap}
      .todo-palette{display:flex;align-items:center;gap:5px;padding:3px 4px;flex-wrap:wrap}
      .todo-swatch{width:21px;height:21px;padding:0;border-radius:50%;border:1px solid rgba(90,75,40,.4);cursor:pointer;background:var(--swatch)}
      .todo-swatch:focus-visible{outline:2px solid var(--todo-ink-soft);outline-offset:2px}
      .todo-swatch[aria-pressed="true"]{box-shadow:0 0 0 2px rgba(255,255,255,.9),0 0 0 3px var(--todo-ink-soft)}
      .todo-time-row{display:flex;flex-direction:column;gap:8px}
      .todo-field{display:flex;flex-direction:column;gap:3px;min-width:0}
      .todo-field > span{font-size:11px;color:var(--todo-ink-faint)}
      .todo-field input,.todo-field select{box-sizing:border-box;width:100%;height:30px;padding:0 7px;border:1px solid rgba(120,100,60,.3);border-radius:7px;background:rgba(120,100,60,.07);color:var(--todo-ink);font:inherit;font-size:12px;outline:none;min-width:0;color-scheme:light}
      .todo-field input:focus,.todo-field select:focus{border-color:var(--todo-ink-soft);box-shadow:0 0 0 2px rgba(93,86,72,.16)}
      .todo-field input::-webkit-calendar-picker-indicator{opacity:.8;cursor:pointer}
      .todo-dt{position:relative;width:100%}
      .todo-dt-btn{box-sizing:border-box;width:100%;height:30px;padding:0 8px;display:flex;align-items:center;justify-content:space-between;gap:6px;border:1px solid rgba(120,100,60,.3);border-radius:7px;background:rgba(120,100,60,.07);color:var(--todo-ink);font:inherit;font-size:12px;cursor:pointer;text-align:left;transition:border-color .12s ease,background .12s ease}
      .todo-dt-btn:hover{border-color:rgba(120,100,60,.5);background:rgba(120,100,60,.11)}
      .todo-dt-btn:focus-visible{outline:none;border-color:var(--todo-ink-soft);box-shadow:0 0 0 2px rgba(93,86,72,.16)}
      .todo-dt-btn .ph{color:var(--todo-ink-faint);opacity:.85}
      .todo-dt-btn .val{font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .todo-dt-btn .ico{flex:none;display:inline-flex;align-items:center;gap:4px;color:var(--todo-ink-soft)}
      .todo-dt-x{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:4px;font-size:13px;line-height:1;color:var(--todo-ink-faint)}
      .todo-dt-x:hover{background:rgba(120,100,60,.16);color:var(--todo-ink)}
      .todo-dt-pop{position:fixed;z-index:10050;box-sizing:border-box;padding:10px;border-radius:10px;background:color-mix(in srgb, var(--todo-paper, #fdf6d9) 78%, #ffffff);border:1px solid rgba(120,100,60,.32);box-shadow:0 8px 22px rgba(43,39,31,.18),0 2px 6px rgba(43,39,31,.08);color:var(--todo-ink, #2b271f);font-family:inherit;line-height:1.5;display:flex;flex-direction:column;gap:8px;user-select:none}
      .todo-dt-head{display:flex;align-items:center;justify-content:space-between;gap:4px}
      .todo-dt-month{font-size:12.5px;font-weight:600;color:var(--todo-ink);letter-spacing:.01em}
      .todo-dt-nav{display:inline-flex;gap:3px}
      .todo-dt-nav button{width:24px;height:24px;padding:0;border:1px solid rgba(120,100,60,.22);border-radius:6px;background:rgba(120,100,60,.06);color:var(--todo-ink-soft);font-size:13px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
      .todo-dt-nav button:hover{background:rgba(120,100,60,.15);color:var(--todo-ink)}
      .todo-dt-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;text-align:center}
      .todo-dt-wd{font-size:10.5px;color:var(--todo-ink-faint);padding:2px 0;font-weight:500}
      .todo-dt-day{height:26px;padding:0;border:1px solid transparent;border-radius:6px;background:transparent;color:var(--todo-ink);font:inherit;font-size:11.5px;font-variant-numeric:tabular-nums;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
      .todo-dt-day:hover{background:rgba(120,100,60,.14)}
      .todo-dt-day.out{color:var(--todo-ink-faint);opacity:.45}
      .todo-dt-day.today{border-color:rgba(120,100,60,.48);font-weight:600}
      .todo-dt-day.sel{background:var(--todo-ink);color:#fdf6d9;font-weight:600;border-color:var(--todo-ink)}
      .todo-dt-day.sel:hover{background:var(--todo-ink-soft)}
      .todo-dt-time{display:flex;align-items:center;justify-content:space-between;gap:6px;padding-top:7px;border-top:1px solid rgba(120,100,60,.18)}
      .todo-dt-time > span{font-size:11px;color:var(--todo-ink-faint)}
      .todo-dt-hm{display:inline-flex;align-items:center;gap:4px}
      .todo-dt-hm select{width:54px !important;height:26px !important;padding:0 5px !important;border:1px solid rgba(120,100,60,.28) !important;border-radius:6px !important;background:rgba(120,100,60,.08) !important;color:var(--todo-ink) !important;font-size:12px !important;font-variant-numeric:tabular-nums;cursor:pointer}
      .todo-dt-hm .sep{font-weight:600;color:var(--todo-ink-soft);font-size:12px}
      .todo-dt-foot{display:flex;align-items:center;justify-content:space-between;gap:6px;padding-top:6px;border-top:1px solid rgba(120,100,60,.18)}
      .todo-dt-foot-r{display:inline-flex;align-items:center;gap:5px}
      .todo-dt-act{height:24px;padding:0 8px;border:1px solid rgba(120,100,60,.24);border-radius:6px;background:rgba(120,100,60,.06);color:var(--todo-ink-soft);font:inherit;font-size:11.5px;cursor:pointer}
      .todo-dt-act:hover{background:rgba(120,100,60,.15);color:var(--todo-ink)}
      .todo-dt-act.primary{background:var(--todo-ink);border-color:var(--todo-ink);color:#fdf6d9;font-weight:500}
      .todo-dt-act.primary:hover{background:var(--todo-ink-soft);border-color:var(--todo-ink-soft)}
      .todo-field-head{display:flex;align-items:center;justify-content:space-between;gap:6px}
      .todo-field-head > span{font-size:11px;color:var(--todo-ink-faint)}
      .todo-time-clear{padding:4px 6px;min-height:24px;border:0;background:none;font-size:11px;line-height:16px;color:var(--todo-ink-faint);cursor:pointer}
      .todo-time-clear:hover{color:var(--todo-danger)}
      .todo-add-end{align-self:flex-start;height:26px;padding:0 9px;border:1px dashed rgba(120,100,60,.35);border-radius:7px;background:rgba(255,255,255,.35);color:var(--todo-ink-soft);font:inherit;font-size:11px;cursor:pointer}
      .todo-add-end:hover{background:rgba(255,255,255,.6);color:var(--todo-ink)}
      .todo-time-hint{margin:0;font-size:11px;line-height:16px;color:var(--todo-ink-faint)}
      .todo-invalid{margin:0;font-size:11px;line-height:16px;color:var(--todo-danger)}
      .todo-status-row{display:flex;flex-wrap:wrap;gap:4px;padding-top:7px;border-top:1px solid rgba(120,100,60,.16)}
      .todo-status-btn{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 8px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--todo-ink-soft);font:inherit;font-size:12px;cursor:pointer}
      .todo-status-btn:hover{background:rgba(80,70,40,.07)}
      .todo-status-btn[aria-pressed="true"]{background:rgba(255,255,255,.85);border-color:rgba(120,100,60,.24);color:var(--todo-ink);font-weight:600}
      .todo-status-btn .dot{width:6px;height:6px;border-radius:50%;background:#8b8476}
      .todo-status-btn[data-status="active"] .dot{background:#3d7e9c}
      .todo-status-btn[data-status="done"] .dot{background:#578a5d}
      .todo-status-btn[data-status="cancelled"] .dot{background:#a7a196}
      .todo-status-btn[data-status="cancelled"]{text-decoration:line-through}
      .todo-details{border-top:1px solid rgba(120,100,60,.16);padding-top:7px}
      .todo-details summary{cursor:pointer;font-size:11px;color:var(--todo-ink-faint);list-style:none}
      .todo-details summary.todo-details-head{display:flex;align-items:center;gap:4px}
      .todo-details:not([open]) .todo-label-plus{display:none}
      .todo-label-plus{display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;padding:0;border:0;border-radius:4px;background:transparent;color:var(--todo-ink-faint);cursor:pointer;transition:background-color .12s,color .12s}
      .todo-label-plus:hover{background:rgba(120,100,60,.12);color:var(--todo-ink)}
      .todo-details summary::-webkit-details-marker{display:none}
      .todo-details[open] summary{margin-bottom:7px}
      .todo-attach-list{display:flex;flex-direction:column;gap:4px;margin:0 0 6px;padding:0;list-style:none}
      .todo-attach{display:flex;align-items:center;gap:7px;min-width:0;padding:5px 7px;border:1px solid rgba(120,100,60,.2);border-radius:7px;background:rgba(255,255,255,.45);font-size:11.5px;line-height:16px}
      .todo-attach.openable{cursor:pointer}
      .todo-attach.openable:hover{background:rgba(120,100,60,.12)}
      .todo-attach.openable:focus-visible{outline:2px solid var(--todo-ink-soft);outline-offset:1px}
      .todo-trash-list{display:flex;flex-direction:column;margin:0;padding:0;list-style:none}
      .todo-trash-row{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px dashed var(--dsw-alias-border-l1)}
      .todo-trash-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
      .todo-trash-when{flex:none;color:var(--dsw-alias-label-tertiary);font-size:11px}
      .todo-ctx-overlay{position:fixed;inset:0;z-index:10000}
      .todo-ctx{position:fixed;z-index:10001;min-width:180px;max-width:260px;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent)}
      .todo-ctx-item{position:relative;display:flex;align-items:center;gap:8px;width:100%;padding:6px 8px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;cursor:pointer;text-align:left}
      .todo-ctx-item:hover:not(:disabled),.todo-ctx-item:focus-visible:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
      .todo-ctx-item:disabled{opacity:.42;cursor:not-allowed}
      .todo-ctx-item .arrow{margin-left:auto;color:var(--dsw-alias-label-tertiary)}
      .todo-ctx-check{display:inline-flex;align-items:center;justify-content:center;width:14px;flex:none;font-size:12px;color:var(--dsw-alias-state-business-primary)}
      .todo-ctx-item .dot{width:6px;height:6px;border-radius:50%;flex:none;background:#8b8476}
      .todo-ctx-item .dot[data-status="active"]{background:#3d7e9c}
      .todo-ctx-item .dot[data-status="done"]{background:#578a5d}
      .todo-ctx-item .dot[data-status="cancelled"]{background:#a7a196}
      .todo-ctx-item .swatch{width:12px;height:12px;border-radius:50%;flex:none;background:var(--swatch);border:1px solid rgba(90,75,40,.3)}
      .todo-ctx-sep{height:1px;margin:4px 6px;background:var(--dsw-alias-border-l1)}
      .todo-ctx-sub{position:absolute;left:100%;top:-4px;z-index:10002;min-width:150px;max-width:220px;max-height:240px;overflow:auto;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent);display:flex;flex-direction:column}
      .todo-ctx.flip-left .todo-ctx-sub{left:auto;right:100%}
      .todo-attach-name{flex:none;max-width:42%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
      .todo-attach-path{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--todo-ink-faint)}
      .todo-attach-warn{flex:none;color:var(--todo-danger)}
      .todo-attach-remove{flex:none;border:0;border-radius:4px;background:transparent;color:var(--todo-ink-faint);font:inherit;font-size:11.5px;padding:1px 4px;cursor:pointer}
      .todo-attach-remove:hover{background:rgba(80,70,40,.08);color:var(--todo-danger)}
      .todo-editor-foot{display:flex;align-items:center;gap:6px;margin-top:1px}
      .todo-textview{cursor:pointer}
      .todo-view-title{margin:0 0 6px;padding-right:30px;font-size:16px;line-height:24px;font-weight:600;color:var(--todo-ink);word-break:break-word}
      .todo-view-body{margin:0 0 10px;min-height:40px;max-height:160px;overflow:auto;font-size:13px;line-height:20px;color:var(--todo-ink-soft);white-space:pre-wrap;word-break:break-word;scrollbar-width:thin;scrollbar-color:rgba(120,100,60,.28) transparent}
      .todo-view-body.can-scroll{mask-image:linear-gradient(180deg,#000 calc(100% - 16px),transparent)}
      .todo-empty-hint{color:var(--todo-ink-faint)}
      .todo-md-code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.92em;background:rgba(120,100,60,.12);border-radius:4px;padding:0 4px}
      .todo-md-pre{margin:4px 0;padding:8px 10px;background:rgba(120,100,60,.1);border:1px solid rgba(120,100,60,.18);border-radius:7px;overflow:auto;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;white-space:pre}
      .todo-md-link{color:#2f5d4a;text-decoration:underline;text-underline-offset:2px;cursor:pointer}
      .todo-md-link:hover{color:#26503f}
      .todo-md-check{display:flex;align-items:flex-start;gap:6px;margin:1px 0;line-height:1.55}
      .todo-md-cb{flex:none;width:13px;height:13px;margin:3.5px 0 0;accent-color:#3f6b45;cursor:pointer}
      .todo-md-check-text{flex:1;min-width:0}
      .todo-md-check.done .todo-md-check-text{text-decoration:line-through;opacity:.62}
      .todo-hl{background:rgba(255,205,66,.5);color:inherit;border-radius:2px;padding:0 1px}
      .todo-quick-hint{font-size:11px;line-height:16px;color:var(--todo-ink-faint)}
      .todo-editor-foot .spacer{flex:1}
      .todo-mini{height:28px;padding:0 10px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--todo-ink-soft);font:inherit;font-size:12px;cursor:pointer}
      .todo-mini:hover{background:rgba(80,70,40,.08)}
      .todo-mini.danger{color:var(--todo-danger)}
      .todo-mini.danger:hover{background:rgba(164,68,60,.1)}

      /* ---------------- 设置弹层 ---------------- */
      .todo-overlay{position:absolute;inset:0;z-index:1000;box-sizing:border-box;display:flex;align-items:center;justify-content:center;padding:20px}
      .todo-editor-modal{position:relative;z-index:1;display:flex;max-height:100%;overflow:auto}
      .todo-mask{position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1);backdrop-filter:var(--dsw-mask-blur);animation:todo-fade var(--ds-transition-duration) var(--ds-ease-in-out)}
      .todo-dialog{position:relative;z-index:1;box-sizing:border-box;display:flex;flex-direction:column;width:min(560px,100%);max-height:100%;padding:0 0 24px;overflow:hidden;border:0;border-radius:var(--dsw-radius-panel);background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent);animation:todo-fade var(--ds-transition-duration) var(--ds-ease-in-out)}
      .todo-dialog-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:22px 14px 12px 24px}
      .todo-dialog-title{margin:0;font-size:16px;line-height:24px;font-weight:500;color:var(--dsw-alias-label-primary)}
      .todo-dialog-close{display:inline-flex;flex:none;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
      .todo-dialog-close:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .todo-dialog-body{display:flex;flex-direction:column;gap:16px;min-height:0;padding:0 24px;overflow:auto;overscroll-behavior:contain}
      .todo-dialog-foot{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:20px 24px 0}
      .todo-setting{display:flex;align-items:flex-start;justify-content:space-between;gap:24px}
      .todo-set{display:flex;flex-direction:column;gap:8px;padding-top:14px;border-top:1px solid var(--dsw-alias-border-l1)}
      .todo-set:first-child{border-top:0;padding-top:0}
      .todo-set-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
      .todo-set-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
      .todo-set-fold{gap:0;padding-top:10px}
      .todo-set-fold:first-child{padding-top:0}
      .todo-set-fold-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
      .todo-set-fold-btn{flex:1;min-width:0;display:flex;align-items:center;gap:7px;padding:4px 0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;text-align:left;cursor:pointer}
      .todo-set-fold-btn:hover .todo-setting-title{color:var(--dsw-alias-state-business-primary)}
      .todo-set-chev{flex:none;width:12px;height:12px;color:var(--dsw-alias-label-tertiary);transition:transform .15s ease}
      .todo-set-fold.open .todo-set-chev{transform:rotate(90deg)}
      .todo-set-fold-body{display:flex;flex-direction:column;gap:8px;padding:8px 0 4px 19px}
      .todo-set-fold-body>.todo-set{border-top:0;padding-top:0}
      .todo-set-fold-tag{font-size:11.5px;color:var(--dsw-alias-label-tertiary);white-space:nowrap}
      .todo-tool-pills{display:flex;flex-wrap:wrap;gap:6px}
      .todo-tool-pills code{padding:2px 6px;border-radius:6px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}
      .todo-remind-grid label{display:flex;flex-direction:column;gap:4px;font-size:11px;color:var(--dsw-alias-label-secondary)}
      .todo-remind-grid input,.todo-remind-grid select{box-sizing:border-box;width:100%;height:28px;padding:0 6px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}
      .todo-sync-seg{display:inline-flex;align-self:flex-start;width:fit-content;gap:2px;padding:2px;border-radius:8px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2)}
      .todo-sync-seg button{border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;padding:4px 10px;cursor:pointer}
      .todo-sync-seg button[aria-pressed="true"]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-weight:600}
      .todo-sync-grid{display:grid;grid-template-columns:1fr 110px;gap:8px}
      .todo-sync-grid label,.todo-sync-field{display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:var(--dsw-alias-label-secondary)}
      .todo-sync-grid input,.todo-sync-field input{box-sizing:border-box;width:100%;height:30px;padding:0 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}
      .todo-sync-row{display:flex;align-items:center;gap:6px}
      .todo-sync-row input{flex:1;min-width:0;font-family:var(--ds-font-family-code)}
      .todo-sync-urls{display:flex;flex-wrap:wrap;gap:6px}
      .todo-sync-url{display:inline-flex;align-items:center;gap:6px;padding:3px 8px;border-radius:6px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);font-family:var(--ds-font-family-code);font-size:11.5px;color:var(--dsw-alias-label-primary)}
      .todo-sync-check{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-secondary);cursor:pointer;user-select:none}
      .todo-sync-check input[type="checkbox"]{width:14px;height:14px;margin:0;cursor:pointer}
      .todo-sync-status{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-secondary)}
      .todo-sync-status i{width:7px;height:7px;border-radius:50%;flex:none;background:var(--dsw-alias-state-idle-primary)}
      .todo-sync-status.ok i{background:var(--dsw-alias-state-success-primary)}
      .todo-sync-status.bad i{background:var(--dsw-alias-state-error-primary)}
      .todo-sync-pill{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:24px;padding:0 8px;border:1px solid transparent;border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:20px;cursor:pointer;white-space:nowrap;transition:background-color .12s}
      .todo-sync-pill:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
      .todo-sync-pill i{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-business-primary)}
      .todo-sync-pill.role-standalone i{background:var(--dsw-alias-state-business-primary)}
      .todo-sync-pill.role-server i{background:var(--dsw-alias-state-success-primary)}
      .todo-sync-pill.role-client i{background:#14b8a6}
      .todo-sync-pill.bad i{background:var(--dsw-alias-state-error-primary)}
      .todo-setting-copy{display:flex;flex-direction:column;gap:4px;min-width:0}
      .todo-setting-title{font-size:14px;line-height:20px;color:var(--dsw-alias-label-primary)}
      .todo-setting-desc{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
      .todo-editor .todo-setting-desc{color:var(--todo-ink-faint)}
      .todo-tool-list{margin:0;padding-left:16px;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}
      .todo-label{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
      .todo-path{margin:0;font-family:var(--ds-font-family-code);font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}
      .todo-dialog .todo-error,.todo-dialog .todo-notice{margin:0}
      .todo-dialog .todo-mini{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-1)}
      .todo-dialog .todo-mini:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l4)}
      .todo-dialog .todo-mini:disabled{opacity:.45;cursor:not-allowed}
      .todo-dialog .todo-mini.primary{background:var(--dsw-alias-button-primary-fill);border-color:transparent;color:var(--dsw-alias-label-primary-foreground);font-weight:600}
      .todo-dialog .todo-mini.primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}
      .todo-dialog .todo-mini.danger{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary);background:transparent}
      .todo-dialog .todo-mini.danger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-danger)}
      .todo-dialog .todo-field > span{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
      .todo-dialog .todo-field select{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l4)}
      .todo-switch{position:relative;box-sizing:border-box;flex:0 0 auto;width:36px;height:20px;padding:2px;border:0;border-radius:999px;background:var(--dsw-alias-border-l3);cursor:pointer;transition:background-color 120ms ease}
      .todo-switch[aria-checked="true"]{background:var(--dsw-alias-brand-primary)}
      .todo-switch:disabled{cursor:not-allowed;opacity:.5}
      .todo-switch .knob{display:block;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-switch-thumb);transition:transform 120ms ease}
      .todo-switch[aria-checked="true"] .knob{background:var(--dsw-alias-label-primary-foreground);transform:translateX(16px)}

      /* ---------------- 设置 → 通用行 ---------------- */
      .todo-general-row{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:16px 0;border-bottom:0.5px solid var(--dsw-alias-border-l2)}
      .todo-general-copy{min-width:0}
      .todo-general-title{font-size:14px;line-height:20px;color:var(--dsw-alias-label-primary)}
      .todo-general-desc{margin-top:4px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}
      .todo-general-status{margin-top:4px;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}
      .todo-general-error{margin-top:4px;color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px}
      .todo-general-control{display:flex;flex:none;align-items:center;gap:4px}

      /* ---------------- 侧栏图标 / 计数 ---------------- */
      .todo-pending{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px;font-variant-numeric:tabular-nums;padding:0 2px}
      .todo-pending-dot{display:block;width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-business-primary)}
      /* 右上入口按钮：贴合宿主图标排的尺寸与配色 */
      .todo-headbtn{position:relative;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;flex:none}
      .todo-headbtn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
      .todo-headbtn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}
      .todo-headbtn .todo-pending-dot{position:absolute;top:3px;right:3px}
      /* 启动待办悬浮框：锚按钮下方、标签条右侧空白带，单行紧凑不遮对话；宿主 token 随外观适配 */
      .todo-bubble{position:fixed;z-index:10002;transform:translateX(-100%);display:inline-flex;align-items:center;gap:8px;padding:5px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-prominent);font-size:12px;line-height:18px;white-space:nowrap;animation:todo-fade .18s ease}
      .todo-bubble-arrow{position:absolute;top:-5px;right:12px;width:8px;height:8px;transform:rotate(45deg);background:var(--dsw-alias-bg-layer-2);border-left:1px solid var(--dsw-alias-border-l2);border-top:1px solid var(--dsw-alias-border-l2)}
      .todo-bubble-view{border:0;background:none;padding:0;color:var(--dsw-alias-state-business-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
      .todo-bubble.overdue{border-color:var(--dsw-alias-state-error-primary)}
      .todo-bubble.overdue .todo-bubble-arrow{border-left-color:var(--dsw-alias-state-error-primary);border-top-color:var(--dsw-alias-state-error-primary)}
      .todo-bubble.running{border-color:var(--dsw-alias-state-business-primary)}
      .todo-bubble.running .todo-bubble-arrow{border-left-color:var(--dsw-alias-state-business-primary);border-top-color:var(--dsw-alias-state-business-primary)}
      .todo-bubble-live{width:7px;height:7px;border-radius:50%;flex:none;background:var(--dsw-alias-state-business-primary);animation:todo-dot-pulse 1.2s ease-in-out infinite}
      .todo-bubble-session{max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:bottom}
      /* 右栏标签体：撑满右栏面板高度 */
      .todo-pane{height:100%;min-height:0;display:flex;flex-direction:column}

      .todo-root :focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}
      .todo-root .todo-note:focus-visible{outline:none;box-shadow:inset 0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary)),var(--dsw-elevation-prominent)}
      .todo-root .todo-search input:focus-visible,.todo-root .todo-note-body:focus-visible,
      .todo-root .todo-editor input:focus-visible,.todo-root .todo-editor textarea:focus-visible,.todo-root .todo-editor select:focus-visible{outline:none}
      .todo-btn.todo-toggle:hover{background:var(--dsw-alias-interactive-bg-hover)}
      @keyframes todo-fade{from{opacity:0}to{opacity:1}}
      @keyframes todo-note-in{from{opacity:0;scale:.92}to{opacity:1;scale:1}}
      @keyframes todo-note-out{to{opacity:0;scale:.9}}
      @keyframes todo-dot-pulse{0%{scale:1}45%{scale:1.7}100%{scale:1}}
      @media (max-width:900px){.todo-brand .sub{display:none}}
      @media (max-width:720px){.todo-topbar{padding:10px 10px}.todo-statusbar{padding:8px 14px}}
      .todo-bulkbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 20px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);font-size:12px;animation:todo-fade .15s ease}
      .todo-bulkbar select{height:26px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}
      .todo-bulkbar .n{color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
      .todo-check{width:14px;height:14px;accent-color:var(--dsw-alias-state-business-primary);cursor:pointer;flex:none}
      .todo-listview{position:relative;flex:1;min-height:0;overflow:auto;padding:8px 20px 16px;scrollbar-width:none;scrollbar-gutter:stable}
      .todo-listview::-webkit-scrollbar{display:none}
      .todo-list-inner{position:relative}
      .todo-list-inner table,.todo-list-inner label,.todo-list-inner h3{position:relative;z-index:1}
      .todo-list-group{margin:0 0 14px}
      .todo-list-group>h3{margin:0 0 6px;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary);display:flex;align-items:center;gap:6px}
      .todo-list-table{width:100%;border-collapse:collapse;font-size:12.5px;table-layout:fixed}
      .todo-list-table col.c-check{width:34px}
      .todo-list-table col.c-title{width:auto}
      .todo-list-table col.c-status{width:110px}
      .todo-list-table col.c-workspace{width:150px}
      .todo-list-table col.c-end{width:120px}
      .todo-list-table col.c-actions{width:118px}
      .todo-list-table th{text-align:left;padding:4px 8px;color:var(--dsw-alias-label-tertiary);font-weight:500;border-bottom:1px solid var(--dsw-alias-border-l1);white-space:nowrap}
      .todo-list-table td{padding:5px 8px;border-bottom:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-primary);vertical-align:middle}
      .todo-list-table tr.selected td{background:var(--dsw-alias-interactive-bg-hover)}
      .todo-list-title{border:0;background:none;padding:0;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;text-align:left;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:middle}
      .todo-list-title:hover{color:var(--dsw-alias-state-business-primary);text-decoration:underline}
      .todo-list-table tr.child .todo-list-title{padding-left:14px;color:var(--dsw-alias-label-secondary)}
      .todo-list-table select{height:24px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;max-width:140px}
      .todo-list-when{color:var(--dsw-alias-label-tertiary);white-space:nowrap;font-variant-numeric:tabular-nums}
      .todo-viewtoggle{display:inline-flex;box-sizing:border-box;height:32px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);overflow:hidden}
      .todo-viewtoggle button{border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;padding:0 10px;height:100%;cursor:pointer}
      .todo-viewtoggle button[aria-pressed="true"]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-weight:600}
      .todo-boxbtn{box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;cursor:pointer;transition:background-color .12s}
      .todo-boxbtn:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .todo-boxbtn[aria-pressed="true"]{background:var(--dsw-alias-interactive-bg-hover);font-weight:600}
      .todo-boxbtn .n{color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
      .todo-pile{position:absolute;cursor:grab}
      .todo-pile.dragging{cursor:grabbing;z-index:9998}
      .todo-pile-back{position:absolute;box-sizing:border-box;width:${NOTE_W}px;height:${NOTE_H}px;border-radius:12px;border:1px solid color-mix(in srgb, var(--todo-paper, var(--todo-paper-cream)) 72%, #7a621f);background:var(--todo-paper, var(--todo-paper-cream));box-shadow:var(--dsw-elevation-panel);opacity:.9}
      .todo-pile-top{position:absolute;left:0;top:0;z-index:1;width:${NOTE_W}px;height:${NOTE_H}px}
      .todo-pile-top .todo-note{box-shadow:-5px 1px 7px rgba(60,40,15,.35)}
      .todo-pile-badge{position:absolute;top:-8px;right:-6px;z-index:2;padding:2px 6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:14px;font-variant-numeric:tabular-nums}
      .todo-pile-badge.side{top:86px;left:-24px;right:auto;box-sizing:border-box;writing-mode:horizontal-tb;text-orientation:mixed;letter-spacing:.5px;padding:4.5px 24px 4.5px 2px;clip-path:inset(0 calc(100% - 24px) 0 0);border-radius:6px 0 0 6px;font-size:10px;line-height:1.2;font-weight:400;color:#fff8ee;background:#c0392b;box-shadow:0 1px 3px rgba(0,0,0,.25);pointer-events:none;transition:background-color .25s}
      .todo-attach-thumb{width:34px;height:34px;object-fit:cover;border-radius:6px;border:1px solid rgba(120,100,60,.25);flex:none;cursor:zoom-in;background:rgba(255,255,255,.4)}
      .todo-preview-img{max-width:100%;max-height:60vh;object-fit:contain;border-radius:8px;display:block;margin:0 auto}
      .todo-preview-pre{margin:0;padding:10px 12px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:8px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.6;white-space:pre-wrap;word-break:break-word;max-height:60vh;overflow:auto}
      .todo-preview-md{max-height:60vh;overflow:auto;font-size:13px;line-height:1.7;color:var(--dsw-alias-label-primary)}
      .todo-remind-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-top:6px}
      .todo-remind-grid label{display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--dsw-alias-label-tertiary)}
      .todo-remind-grid input,.todo-remind-grid select{height:26px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;padding:0 6px}
      /* 画布缩放控件 + SVG 依赖连线 + 置顶标记 + 周期控件 + 排期视图 */
      .todo-wall-wrap{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden}
      .todo-canvas-sizer{position:relative;min-width:100%}
      .todo-zoom-pill{position:absolute;right:14px;bottom:14px;z-index:12;display:inline-flex;align-items:center;gap:0;padding:2px;border:1px solid rgba(122,98,31,.28);border-radius:8px;background:color-mix(in srgb, var(--todo-paper-cream) 86%, #e4cfa8);backdrop-filter:blur(4px);box-shadow:0 2px 6px rgba(74,54,24,.14),inset 0 1px 0 rgba(255,255,255,.55);font-size:11.5px;color:var(--todo-ink-soft);opacity:.86;transition:opacity .15s,box-shadow .15s}
      .todo-zoom-pill:hover,.todo-zoom-pill:focus-within{opacity:1;box-shadow:0 3px 10px rgba(74,54,24,.18),inset 0 1px 0 rgba(255,255,255,.6)}
      .todo-zoom-pill button{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:22px;padding:0 6px;border:0;border-radius:6px;background:transparent;color:var(--todo-ink-soft);font:inherit;font-size:11.5px;font-variant-numeric:tabular-nums;cursor:pointer;transition:background-color .12s,color .12s}
      .todo-zoom-pill button:hover{background:rgba(120,100,60,.14);color:var(--todo-ink)}
      .todo-zoom-pill button:disabled{opacity:.38;cursor:default;background:transparent}
      .todo-zoom-sep{width:1px;height:12px;background:rgba(120,100,60,.2);flex:none}
      .todo-dep-svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;overflow:visible}
      .todo-dep-path{fill:none;stroke-width:1.6;transition:opacity .15s,stroke-width .15s}
      .todo-dep-path.pending{stroke:#c4783c;stroke-dasharray:5 3.5;opacity:.68}
      .todo-dep-path.done{stroke:#5f8c60;opacity:.32}
      .todo-dep-path.hi{stroke-width:2.3;opacity:.96}
      .todo-dep-path.dim{opacity:.14}
      .todo-note.pinned{z-index:3}
      .todo-pinned-badge{display:inline-flex;align-items:center;justify-content:center;vertical-align:-2px;margin-right:4px;color:#b8781d}
      .todo-editor-pin{position:absolute;top:10px;right:38px;width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:6px;background:transparent;color:var(--todo-ink-faint);cursor:pointer;padding:0;transition:background-color .12s,color .12s}
      .todo-editor-pin:hover{background:rgba(120,100,60,.14);color:var(--todo-ink)}
      .todo-editor-pin[aria-pressed="true"]{color:#b8781d}
      .todo-label-chip.dep{background:rgba(196,120,60,.15);border-color:rgba(196,120,60,.36);color:#8f5020}
      .todo-label-chip.recur{background:rgba(76,120,168,.13);border-color:rgba(76,120,168,.3);color:#355d86}
      .todo-recur-box{display:flex;flex-direction:column;gap:6px;margin-top:2px}
      .todo-recur-cron{box-sizing:border-box;width:100%;height:28px;padding:0 8px;border:1px solid rgba(120,100,60,.3);border-radius:7px;background:rgba(120,100,60,.07);color:var(--todo-ink);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;outline:none}
      .todo-recur-cron:focus{border-color:var(--todo-ink-soft);box-shadow:0 0 0 2px rgba(93,86,72,.16)}
      .todo-recur-cron.bad{border-color:var(--todo-danger)}
      .todo-recur-bar{display:flex;align-items:center;justify-content:space-between;gap:4px;flex-wrap:nowrap}
      .todo-recur-right{display:inline-flex;align-items:center;gap:6px;margin-left:auto;flex:none}
      .todo-recur-run{height:24px;padding:0 6px;border:1px solid rgba(76,120,168,.38);border-radius:6px;background:rgba(76,120,168,.12);color:#2d547c;font:inherit;font-size:11px;font-weight:500;cursor:pointer;white-space:nowrap;transition:background-color .12s,border-color .12s}
      .todo-recur-run:hover{background:rgba(76,120,168,.22);border-color:rgba(76,120,168,.55)}
      .todo-note.recurring{border-top:3px solid #4d78a6}
      .todo-note.recurring.auto{border-top-color:#d92d20}
      .todo-note.recurring.ended{border-top-color:#9a9282}
      .todo-note.recurring .todo-note-title{padding-right:10px}
      .todo-note.recurring:has(.todo-recur-corner.shifted) .todo-note-title{padding-right:30px}
      .todo-editor.recurring{border-top:3px solid #4d78a6}
      .todo-editor.recurring.auto{border-top-color:#d92d20}
      .todo-editor.recurring.ended{border-top-color:#9a9282}
      .todo-recur-corner{position:absolute;top:4px;right:5px;z-index:2;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;font-size:12.5px;line-height:1;font-weight:600;color:#4d78a6;pointer-events:none;user-select:none}
      .todo-recur-corner.auto{color:#d92d20}
      .todo-recur-corner.ended{color:#7a7265}
      .todo-recur-corner.shifted{right:22px}
      .todo-sched-row.recurring{border-left:3px solid #4d78a6}
      .todo-sched-row.recurring.auto{border-left-color:#d92d20}
      .todo-sched-row.recurring.ended{border-left-color:#9a9282}
      .todo-list-table tr.recurring td:first-child{box-shadow:inset 3px 0 0 #4d78a6}
      .todo-list-table tr.recurring.auto td:first-child{box-shadow:inset 3px 0 0 #d92d20}
      .todo-list-table tr.recurring.ended td:first-child{box-shadow:inset 3px 0 0 #9a9282}
      .todo-exec-seg{display:inline-flex;gap:2px;padding:2px;border-radius:7px;background:rgba(120,100,60,.09);border:1px solid rgba(120,100,60,.18);flex:none}
      .todo-exec-seg button{border:0;border-radius:5px;background:transparent;color:var(--todo-ink-soft);font:inherit;font-size:11px;padding:3px 6px;cursor:pointer;white-space:nowrap;transition:background-color .12s,color .12s}
      .todo-exec-seg button[aria-pressed="true"]{background:rgba(255,252,240,.9);color:var(--todo-ink);font-weight:600;box-shadow:0 1px 2px rgba(60,40,15,.12)}
      .todo-recur-check{display:inline-flex;align-items:center;gap:4px;font-size:11px;color:var(--todo-ink-soft);cursor:pointer;user-select:none;white-space:nowrap}
      .todo-editor .todo-field .todo-recur-check input[type="checkbox"],.todo-recur-check input[type="checkbox"]{width:13px;height:13px;min-width:13px;padding:0;margin:0;border:0;background:transparent;box-shadow:none;accent-color:#4d78a6;cursor:pointer;flex:none}
      .todo-recur-meta{font-size:11px;line-height:15px;color:var(--todo-ink-faint);margin:-2px 0 0}
      .todo-recur-meta.bad{color:var(--todo-danger)}
      .todo-sched-group{margin:0 0 16px}
      .todo-sched-head{display:flex;align-items:center;gap:6px;margin:0 0 8px;font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-secondary)}
      .todo-sched-head.overdue{color:var(--dsw-alias-state-error-primary)}
      .todo-sched-head.today{color:#35628d}
      .todo-sched-head .n{font-weight:500;opacity:.75;font-variant-numeric:tabular-nums}
      .todo-sched-list{display:flex;flex-direction:column;gap:6px}
      .todo-sched-row{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:9px;border:1px solid color-mix(in srgb, var(--todo-paper, var(--todo-paper-cream)) 74%, #7a621f);background:var(--todo-paper, var(--todo-paper-cream));color:var(--todo-ink);box-shadow:0 1px 2px rgba(60,40,15,.08)}
      .todo-sched-row.quiet{opacity:.68}
      .todo-sched-row .todo-sched-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
      .todo-sched-row .todo-sched-top{display:flex;align-items:center;gap:6px;min-width:0}
      .todo-sched-title{border:0;background:none;padding:0;color:var(--todo-ink);font:inherit;font-size:13px;font-weight:600;text-align:left;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
      .todo-sched-title:hover{text-decoration:underline}
      .todo-sched-meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:11px;color:var(--todo-ink-faint)}
      .todo-sched-meta .overdue{color:#a8332c;font-weight:600}
      .todo-sched-actions{display:flex;align-items:center;gap:4px;flex:none}
      .todo-sched-actions select{height:24px;border:1px solid rgba(120,100,60,.28);border-radius:6px;background:rgba(255,255,255,.55);color:var(--todo-ink);font:inherit;font-size:11.5px;padding:0 4px;color-scheme:light}
      .todo-sched-btn{height:24px;padding:0 7px;border:1px solid rgba(120,100,60,.28);border-radius:6px;background:rgba(255,255,255,.5);color:var(--todo-ink-soft);font:inherit;font-size:11px;cursor:pointer;white-space:nowrap}
      .todo-sched-btn:hover{background:rgba(255,255,255,.85);color:var(--todo-ink)}
      @media (prefers-reduced-motion:reduce){.todo-mask,.todo-dialog{animation:none}.todo-note,.todo-note.arranging,.todo-note.removing,.todo-note.pulse .todo-tag .dot,.todo-note.pulse .todo-ribbon,.todo-editor .title,.todo-editor textarea,.todo-textview,.todo-bubble,.todo-bulkbar,.todo-switch,.todo-switch .knob,.todo-search{transition:none;animation:none}.todo-note:hover{margin-top:0}}
      /* 窄右栏响应式：chips 独立成行横滑，搜索与按钮收紧 */
      @container (max-width:560px){
        .todo-topbar{padding:10px 10px;gap:6px 8px}
        .todo-search{width:110px}
        .todo-tools{flex-wrap:nowrap}
        .todo-chips{order:3;flex:1 1 100%;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}
        .todo-chips::-webkit-scrollbar{display:none}
      }
      @container (max-width:400px){
        .todo-search{width:96px}
        .todo-brand h1{font-size:14px}
        .todo-btn{padding:0 8px}
        .todo-status-hint{display:none}
      }
      @container (max-width:360px){
        .todo-topbar{padding:6px 8px;gap:4px 6px}
        .todo-chip{padding:3px 7px;font-size:11.5px}
        .todo-statusbar{padding:4px 8px;gap:6px}
        .todo-live-badge,.todo-llm-badge,.todo-sync-badge{padding:2px 6px;font-size:10.5px}
        .todo-editor{width:calc(100% - 12px);padding:10px 10px 9px}
        .todo-bulkbar{padding:6px 8px;gap:5px}
        .todo-zoom{right:8px;bottom:34px}
      }
      .todo-note.recurring.paused{border-top-color:#b8860b}
      .todo-editor.recurring.paused{border-top-color:#b8860b}
      .todo-recur-corner.paused{background:rgba(184,134,11,.16);color:#9a6b00;border-color:rgba(184,134,11,.35)}
      .todo-recur-hist{display:flex;flex-direction:column;gap:4px;width:100%;margin-top:6px;padding-top:6px;border-top:1px dashed rgba(120,100,60,.22);box-sizing:border-box}
      .todo-recur-hist-head{font-size:11px;color:var(--todo-ink-faint);display:flex;align-items:center;justify-content:space-between}
      .todo-recur-hist-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:3px;max-height:110px;overflow-y:auto;overflow-x:hidden}
      .todo-recur-hist-item{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--todo-ink-soft);font-variant-numeric:tabular-nums;min-width:0}
      .todo-recur-hist-item .ts{flex:none;white-space:nowrap}
      .todo-recur-hist-item .dot{width:6px;height:6px;border-radius:50%;flex:none;background:#16a34a}
      .todo-recur-hist-item .dot.err{background:#dc2626}
      .todo-recur-hist-item button{border:0;background:transparent;color:#2f6aa3;font:inherit;font-size:11px;padding:0;cursor:pointer;text-decoration:underline;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;flex:1;text-align:left}
      .todo-recur-hist-item button:hover{color:#1d4f82}
      .todo-note.unlocked-pulse{animation:todo-unlock-pulse 1.6s ease-out}
      @keyframes todo-unlock-pulse{0%{box-shadow:0 0 0 0 rgba(22,163,74,.55)}60%{box-shadow:0 0 0 8px rgba(22,163,74,0)}100%{box-shadow:none}}
      .todo-conflict-box{margin-top:6px;padding:8px 10px;border-radius:8px;border:1px solid rgba(217,119,6,.45);background:rgba(245,158,11,.12);color:var(--todo-ink);font-size:11.5px;display:flex;flex-direction:column;gap:6px}
      .todo-conflict-actions{display:flex;gap:6px;flex-wrap:wrap}
    `

    /** 入口按钮先于墙面板挂载，CSS 必须全局注入一次，不能只靠面板组件内的 <style>。 */
    function ensureStyle() {
      if (typeof document === 'undefined') return () => {}
      const id = 'wysl-dsh-sticky-wall-style'
      let node = document.getElementById(id)
      let created = false
      if (!node) {
        node = document.createElement('style')
        node.id = id
        node.textContent = CSS
        document.head.appendChild(node)
        created = true
      }
      return () => {
        if (created && node && node.parentNode) node.parentNode.removeChild(node)
      }
    }

    function formatEntry(entry, params) {
      if (typeof entry !== 'string') return ''
      if (!params) return entry
      return entry.replace(/\{(\w+)\}/g, (match, name) => (params[name] === undefined ? match : String(params[name])))
    }

    function requestErrorText(t, result) {
      if (!result) return t('requestFailed')
      if (result.error === 'AUTH' || result.code === 'AUTH') return t('authError')
      const known = {
        NOT_FOUND: 'errNotFound',
        STATUS_INVALID: 'errStatus',
        TIME_INVALID: 'errTime',
        ATTACHMENTS_LIMIT: 'errAttachments',
        ATTACHMENT_INVALID: 'errAttachmentInvalid',
        WALL_FULL: 'errWallFull',
        CONFIG_INVALID: 'errConfig',
        PARENT_CYCLE: 'errParentCycle',
        DEPENDENCY_CYCLE: 'errDepCycle',
        DEPENDENCY_INVALID: 'errInvalid',
        RECURRENCE_INVALID: 'errRecurrence',
        SYNC_READ_ONLY: 'errSyncReadOnly',
        SYNC_OFFLINE: 'errSyncOffline',
        SYNC_AUTH_FAILED: 'errSyncAuth',
        SYNC_URL_INVALID: 'errSyncUrl',
        SYNC_TOKEN_REQUIRED: 'errSyncToken',
        SYNC_RATE_LIMITED: 'errSyncRateLimit',
        CONFLICT: 'errConflict',
        COLOR_INVALID: 'errInvalid',
        POSITION_INVALID: 'errInvalid',
        INVALID: 'errInvalid',
        SUBTASKS_INVALID: 'errInvalid',
      }
      const key = known[result.code]
      return key ? t(key) : t('requestFailed')
    }

    function pad(value) {
      return String(value).padStart(2, '0')
    }

    function toLocalInput(iso) {
      if (!iso) return ''
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return ''
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    function fromLocalInput(value) {
      if (!value) return null
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return null
      return date.toISOString()
    }

    function formatWhen(value) {
      if (!value) return ''
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return value
      return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    }
