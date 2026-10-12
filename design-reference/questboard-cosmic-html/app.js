'use strict';
/* QUESTBOARD OPS - original interactive SaaS concept, no backend required. */
const ICONS = {
  'house':'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  'chart':'<path d="M3 3v18h18"/><rect x="6" y="12" width="3" height="6" rx=".4"/><rect x="11" y="8" width="3" height="10" rx=".4"/><rect x="16" y="5" width="3" height="13" rx=".4"/>',
  'boxes':'<path d="M3 7h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 18h7"/><path d="M6 14v4"/>',
  'check-square':'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m7 12 4 4 6-8"/>',
  'users':'<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  'shield':'<path d="m12 2 8 4v6c0 5-3.3 8.4-8 10-4.7-1.6-8-5-8-10V6z"/><path d="m9 12 2 2 4-4"/>',
  'file':'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',
  'settings':'<path d="M12 2l2 2.2 3-.5.7 2.9 2.8 1.2-1 2.9 1 2.8-2.8 1.3-.7 2.8-3-.5L12 20l-2-2.4-3 .5-.7-2.8-2.8-1.3 1-2.8-1-2.9 2.8-1.2.7-2.9 3 .5z"/><circle cx="12" cy="11" r="3"/>',
  'search':'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  'chevron-down':'<path d="m6 9 6 6 6-6"/>',
  'chevron-right':'<path d="m9 5 7 7-7 7"/>',
  'bell':'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  'menu':'<path d="M4 7h16M4 12h16M4 17h16"/>',
  'x':'<path d="M5 5l14 14M19 5 5 19"/>',
  'plus':'<path d="M12 4v16M4 12h16"/>',
  'activity':'<path d="M2 12h4l3-7 4 14 3-7h6"/>',
  'globe':'<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2c6 6 6 14 0 20M12 2c-6 6-6 14 0 20"/>',
  'zap':'<path d="m13 2-9 11h7l-1 9 10-12h-7z"/>',
  'user-plus':'<circle cx="9" cy="8" r="4"/><path d="M2 21v-2a6 6 0 0 1 12 0v2M19 8v8M15 12h8"/>',
  'download':'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  'grid':'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  'arrow-up':'<path d="M12 19V5m-7 7 7-7 7 7"/>',
  'arrow-right':'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  'check':'<path d="m5 12 5 5L20 7"/>',
  'circle-alert':'<circle cx="12" cy="12" r="10"/><path d="M12 7v6m0 4h.01"/>',
  'filter':'<path d="M3 4h18l-7 8v7l-4 2v-9z"/>',
  'calendar':'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 9h18M7 3v4M17 3v4"/>',
  'sparkles':'<path d="m12 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2zM20 18l.6 1.4L22 20l-1.4.6L20 22l-.6-1.4L18 20l1.4-.6z"/>',
  'lock':'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  'cpu':'<rect x="5" y="5" width="14" height="14" rx="1"/><path d="M9 9h6v6H9zM9 1v4M15 1v4M9 19v4M15 19v4M19 9h4M19 15h4M1 9h4M1 15h4"/>',
  'terminal':'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m7 9 4 3-4 3M13 16h4"/>',
  'refresh':'<path d="M20 11a8 8 0 0 0-14-5L3 9m0-6v6h6M4 13a8 8 0 0 0 14 5l3-3m0 6v-6h-6"/>',
  'database':'<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 4 18 4 18 0V5M3 12c0 4 18 4 18 0"/>',
  'check-circle':'<circle cx="12" cy="12" r="10"/><path d="m7 12 3 3 7-7"/>',
  'info':'<circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7v.01"/>',
  'target':'<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  'folder':'<path d="M3 5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v12H3z"/>',
  'layers':'<path d="m12 2 10 6-10 6L2 8zM2 12l10 6 10-6M2 16l10 6 10-6"/>',
  'clock':'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  'command':'<path d="M9 7V5a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v14a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z"/>',
  'rocket':'<path d="M5 14c4-8 8-10 16-11-1 8-3 12-11 16zM5 14l-2 7 7-2M15 8h.01"/>',
  'sort':'<path d="M7 20V4m-4 4 4-4 4 4M17 4v16m-4-4 4 4 4-4"/>'
};
const icon = (key)=>`<svg class="ui-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[key]||ICONS.info}</svg>`;
const esc = (s) => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const local = {
  get:(k)=>{try{return localStorage.getItem(k)}catch(e){return null}},
  set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){/* storage disabled */}},
  del:(k)=>{try{localStorage.removeItem(k)}catch(e){/* storage disabled */}}
};
const SEED_PROJECTS=[
  {id:'p1',name:'Orbit Website',code:'ORB-001',description:'New customer experience and landing page refresh.',progress:78},
  {id:'p2',name:'Mobile App',code:'MOB-002',description:'Companion app experience for teams on the go.',progress:62},
  {id:'p3',name:'Internal Tools',code:'INT-003',description:'Admin tools, automation and shared workspaces.',progress:94},
  {id:'p4',name:'AI Playground',code:'AIP-004',description:'Prototype intelligent features and agent workflows.',progress:48},
  {id:'p5',name:'Brand Refresh',code:'BRD-005',description:'Rebuild the identity system and design library.',progress:83},
  {id:'p6',name:'Customer Portal',code:'CSP-006',description:'Self-service workspace with account intelligence.',progress:56},
  {id:'p7',name:'Data Platform',code:'DAT-007',description:'Reliable analytics infrastructure and pipelines.',progress:31},
  {id:'p8',name:'Design System',code:'DSG-008',description:'Component library, tokens and documentation.',progress:89},
  {id:'p9',name:'Billing Engine',code:'BIL-009',description:'Subscriptions, invoicing and usage telemetry.',progress:64},
  {id:'p10',name:'Onboarding v2',code:'ONB-010',description:'Improve the first five minutes for new teams.',progress:74},
  {id:'p11',name:'Secure Cloud',code:'SEC-011',description:'Protect infrastructure and operational access.',progress:71},
  {id:'p12',name:'Developer SDK',code:'SDK-012',description:'Tools and documentation for platform partners.',progress:43}
];
const SEED_TASKS=[
  {id:'t1',name:'Audit responsive design tokens',project:'Orbit Website',owner:'Maya Tan',priority:'High',status:'In Progress'},
  {id:'t2',name:'Implement dashboard components',project:'Internal Tools',owner:'Noah Kim',priority:'Critical',status:'In Progress'},
  {id:'t3',name:'Release beta build',project:'Mobile App',owner:'Liam Park',priority:'High',status:'To Do'},
  {id:'t4',name:'Connect project activity widgets',project:'AI Playground',owner:'Alex Rivera',priority:'Medium',status:'To Do'},
  {id:'t5',name:'Finalize brand typography',project:'Brand Refresh',owner:'Sofia Chen',priority:'Low',status:'Done'},
  {id:'t6',name:'Approve onboarding copy',project:'Onboarding v2',owner:'Maya Tan',priority:'Medium',status:'Done'},
  {id:'t7',name:'Review firewall access policy',project:'Secure Cloud',owner:'Liam Park',priority:'High',status:'Done'},
  {id:'t8',name:'Update API integration guide',project:'Developer SDK',owner:'Noah Kim',priority:'Medium',status:'To Do'},
  {id:'t9',name:'Validate billing metrics',project:'Billing Engine',owner:'Sofia Chen',priority:'High',status:'To Do'},
  {id:'t10',name:'Publish design system v1.2',project:'Design System',owner:'Maya Tan',priority:'Medium',status:'In Progress'}
];
const SEED_PEOPLE=[
  {name:'Alex Rivera',role:'Workspace Owner',presence:'Online',tag:'Admin'},
  {name:'Maya Tan',role:'Product Designer',presence:'Online',tag:'Design'},
  {name:'Noah Kim',role:'Frontend Developer',presence:'Online',tag:'Dev'},
  {name:'Sofia Chen',role:'Product Manager',presence:'In a meeting',tag:'Product'},
  {name:'Liam Park',role:'DevOps Engineer',presence:'Online',tag:'Infra'},
  {name:'Jules Wong',role:'Data Analyst',presence:'Online',tag:'Data'},
  {name:'Nina Carter',role:'QA Engineer',presence:'Away',tag:'QA'},
  {name:'Kai Ito',role:'Security Engineer',presence:'Online',tag:'Security'}
];
const SEED_ALERTS=[
  {id:'a1',level:'high',message:'Unusual login location detected',time:'12m ago'},
  {id:'a2',level:'medium',message:'API rate limit at 80%',time:'1h ago'},
  {id:'a3',level:'info',message:'New team member joined',time:'3h ago'},
  {id:'a4',level:'resolved',message:'Backup completed successfully',time:'8h ago'}
];
const SEED_ACTIVITY=[
  {avatar:2,name:'Maya updated the design system',detail:'Project / Orbit Website',time:'2m ago'},
  {avatar:3,name:'Noah completed 8 tasks',detail:'Mission / Website Revamp',time:'18m ago'},
  {avatar:1,name:'Alex created a new project',detail:'Project / Internal Tools',time:'2h ago'},
  {avatar:4,name:'Sofia commented on a task',detail:'"Looks great!"',time:'2h ago'},
  {avatar:5,name:'Liam deployed a new build',detail:'Production / v1.2.3',time:'3h ago'}
];
function loadArray(key,seed){
  try{const data=JSON.parse(local.get(key));return Array.isArray(data)?data:structuredClone(seed)}catch(e){return structuredClone(seed)}
}
const state={
  page:'overview',projects:loadArray('qb-cosmic-projects',SEED_PROJECTS),tasks:loadArray('qb-cosmic-tasks',SEED_TASKS),people:loadArray('qb-cosmic-people',SEED_PEOPLE),
  acknowledged:loadArray('qb-cosmic-alerts',[]),chartRange:'14',chartProject:'all',taskFilter:'all',taskSearch:'',projectScope:'all',
  showGrid:local.get('qb-cosmic-grid')!=='false',motion:local.get('qb-cosmic-motion')!=='false'
};
const save=()=>{local.set('qb-cosmic-projects',JSON.stringify(state.projects));local.set('qb-cosmic-tasks',JSON.stringify(state.tasks));local.set('qb-cosmic-people',JSON.stringify(state.people));local.set('qb-cosmic-alerts',JSON.stringify(state.acknowledged))};
const routeNames={overview:'Overview',analytics:'Analytics',projects:'Projects',tasks:'Tasks',team:'Team',security:'Security Ops',reports:'Reports',settings:'Settings'};
const $=(selector,root=document)=>root.querySelector(selector);
const $$=(selector,root=document)=>[...root.querySelectorAll(selector)];
function hydrateIcons(root=document){$$('[data-icon]',root).forEach(el=>{el.innerHTML=icon(el.dataset.icon)})}
function applyPrefs(){document.body.classList.toggle('pixel-grid',state.showGrid);document.body.classList.toggle('no-motion',!state.motion)}
function avatar(i){const name=`avatar-${((i-1)%8+8)%8+1}.svg`;return typeof INLINE_ASSETS==='object'&&INLINE_ASSETS[name]?INLINE_ASSETS[name]:'assets/'+name}
function persistAndRerender(msg){save();render();if(msg)toast(msg)}
function fmtCount(n){return String(n).padStart(2,'0')}
function pageTitle(crumb,title,desc,action=''){return `<div class="section-heading"><div><div class="crumb">// ${esc(crumb.toUpperCase())}</div><h1>${esc(title)}</h1><p>${esc(desc)}</p></div>${action}</div>`}
function chip(label,cls){return `<span class="status-chip ${cls||''}">${esc(label)}</span>`}
function severity(level){return `<span class="severity-badge ${esc(level)}">${esc(level[0].toUpperCase()+level.slice(1))}</span>`}
function bars(color=''){return `<span class="mini-bars" style="--barcolor:${color||'var(--purple)'}" aria-hidden="true">${[9,17,11,24,15,27,18].map(h=>`<i style="--h:${h}"></i>`).join('')}</span>`}
function metrics(){
  const completed=245+state.tasks.filter(t=>t.status==='Done').length;
  return `<div class="kpi-grid">
    ${metric('boxes','ACTIVE PROJECTS',fmtCount(state.projects.length),'up +33%','vs last month','projects','mint')}
    ${metric('check-square','TASKS COMPLETED',completed,'up +12%','vs last month','tasks','mint')}
    ${metric('users','TEAM MEMBERS',fmtCount(state.people.length),'up +0%','no change','team','cyan')}
    ${metric('shield','SECURITY SCORE','99%','up +4%','vs last month','security','pink')}
  </div>`;
}
function metric(symbol,label,value,delta,note,to,tone){return `<button type="button" class="kpi-card" data-route="${to}" aria-label="Open ${esc(label)}"><span class="kpi-icon ${tone}">${icon(symbol)}</span><span class="kpi-text"><span class="kpi-label">${label}</span><span class="kpi-value-row"><strong class="kpi-value">${esc(value)}</strong><span class="kpi-trend ${tone==='cyan'?'cyan':''}">${esc(delta)}<small>${esc(note)}</small></span></span></span>${bars(tone==='pink'?'var(--pink)':tone==='cyan'?'var(--cyan)':tone==='mint'?'var(--purple)':'var(--purple)')}</button>`}
function chartPanel(){return `<section class="panel chart-panel"><div class="panel-head"><div class="panel-head-left"><span class="panel-icon">${icon('chart')}</span><div><h2>PROJECT ACTIVITY</h2><p>Progress across all workspaces / sample metrics</p></div></div><div class="panel-head-actions"><select class="pill-select" id="chartRange" aria-label="Chart time range"><option value="7" ${state.chartRange==='7'?'selected':''}>Last 7 days</option><option value="14" ${state.chartRange==='14'?'selected':''}>Last 14 days</option><option value="30" ${state.chartRange==='30'?'selected':''}>Last 30 days</option></select><select class="pill-select" id="chartProject" aria-label="Chart project filter"><option value="all">All Projects</option>${state.projects.map(p=>`<option value="${esc(p.id)}" ${state.chartProject===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></div></div><div class="chart-legend"><span><i class="legend-purple"></i>Tasks Created</span><span><i class="legend-mint"></i>Tasks Completed</span><span><i class="legend-cyan"></i>Team Activity</span></div><div class="chart-canvas" id="chartCanvas" aria-label="Sample project activity chart"></div><div class="chart-caption">ILLUSTRATIVE SERIES / SWITCH DATE RANGE OR PROJECT</div></section>`}
function quickPanel(){const actions=[['plus','New Project','Create a workspace','new-project',''],['user-plus','Invite Team Member','Add to organization','invite','cyan'],['check-square','Create Task','Turn ideas into action','new-task','mint'],['file','Generate Report','Export workspace data','report','pink']];return `<section class="panel quick-panel"><div class="panel-head"><div class="panel-head-left"><span class="panel-icon mint">${icon('zap')}</span><h2>QUICK ACTIONS</h2></div><button class="panel-link" data-route="projects">VIEW ALL ${icon('arrow-right')}</button></div><div class="quick-grid">${actions.map(([ico,name,desc,key,tone])=>`<button type="button" class="quick-action" data-action="${key}"><span class="quick-icon ${tone}">${icon(ico)}</span><span class="quick-text"><strong>${name}</strong><small>${desc}</small></span>${icon('chevron-right')}</button>`).join('')}</div></section>`}
function alertList(showAll=false){const data=showAll?[...SEED_ALERTS,...SEED_ALERTS.map((a,i)=>({...a,id:a.id+'-history',message:['Routine access scan completed','Node cluster latency normalized','Workspace access reviewed','Backup encryption verified'][i],time:['1d ago','2d ago','3d ago','4d ago'][i]}))]:SEED_ALERTS;return `<div class="alert-list">${data.map(a=>{const ack=state.acknowledged.includes(a.id);const level=ack?'resolved':a.level;return `<button type="button" class="alert-row" data-action="alert" data-id="${esc(a.id)}" title="${ack?'Acknowledged':'Click to acknowledge alert'}"><span class="severity-dot ${level}"></span>${severity(level)}<span class="alert-message">${esc(a.message)}</span><time class="alert-time">${a.time}</time></button>`}).join('')}</div>`}
function alertsPanel(){return `<section class="panel alert-panel"><div class="panel-head"><div class="panel-head-left"><span class="panel-icon pink">${icon('bell')}</span><h2>ACTIVE ALERTS</h2></div><button type="button" class="panel-link" data-route="security">VIEW ALL ${icon('arrow-right')}</button></div>${alertList(false)}</section>`}
function mapPanel(large=false){return `<section class="panel map-panel ${large?'map-large-panel':''}"><div class="panel-head"><div class="panel-head-left"><span class="panel-icon mint">${icon('target')}</span><h2>LIVE SYSTEM MAP</h2></div><span class="severity-badge resolved">LIVE DEMO</span></div><div class="map-box"><img src="assets/system-map.svg" alt="Illustrative connected world nodes diagram"/><div class="map-hint">Singapore (SG)<small>12ms / Online</small></div></div><div class="map-legend"><span><i class="severity-dot resolved"></i>Online 7</span><span><i class="severity-dot medium"></i>Degraded 1</span><span><i class="severity-dot high"></i>Offline 0</span></div></section>`}
function recentPanel(){return `<section class="panel activity-panel"><div class="panel-head"><div class="panel-head-left"><span class="panel-icon cyan">${icon('activity')}</span><h2>RECENT ACTIVITY</h2></div><button class="panel-link" data-route="tasks">VIEW ALL ${icon('arrow-right')}</button></div><div class="feed-list">${SEED_ACTIVITY.map(a=>`<div class="feed-item"><img src="${avatar(a.avatar)}" alt=""><div class="feed-text"><strong>${esc(a.name)}</strong><small>${esc(a.detail)}</small></div><time>${esc(a.time)}</time></div>`).join('')}</div></section>`}
function teamPanel(){return `<section class="panel team-panel"><div class="panel-head"><div class="panel-head-left"><span class="panel-icon mint">${icon('users')}</span><h2>TEAM STATUS</h2></div><button class="panel-link" data-route="team">VIEW ALL ${icon('arrow-right')}</button></div><div class="team-list">${state.people.slice(0,5).map((p,i)=>`<div class="team-person"><img src="${avatar(i+1)}" alt=""><div class="person-info"><strong>${esc(p.name)}</strong><small><span style="color:${p.presence==='Online'?'var(--mint)':'var(--yellow)'}">&#9679;</span> ${esc(p.presence)} / ${esc(p.role)}</small></div><span class="person-role ${p.tag==='Admin'?'admin':p.tag==='Dev'?'dev':p.tag==='Product'?'product':''}">${esc(p.tag)}</span></div>`).join('')}</div></section>`}
function overview(){return `<div class="hero"><div class="hero-art" aria-hidden="true"><img src="assets/cosmic-city.svg" alt=""></div><div class="hero-copy"><div class="eyebrow"><span>//</span> DASHBOARD</div><h1>MISSION CONTROL</h1><p>TRACK PROGRESS &nbsp; / &nbsp; MONITOR SYSTEMS &nbsp; / &nbsp; SHIP GREAT WORK</p></div><div class="hero-slogan">SAME TEAM.<br>BIGGER MISSIONS.</div></div>${metrics()}<div class="dashboard-middle">${chartPanel()}<div class="side-stack">${quickPanel()}${alertsPanel()}</div></div><div class="dashboard-bottom">${mapPanel()}${recentPanel()}${teamPanel()}</div><div class="demo-note">${icon('info')} INTERACTIVE FRONTEND TEMPLATE / DEMO DATA, NOT LIVE TELEMETRY</div>`}
function analytics(){return pageTitle('Analytics / Workspace','WORKSPACE ANALYTICS','Explore the example data and switch chart range or project.')+metrics()+`<div class="two-up">${chartPanel()}<section class="panel"><div class="panel-head"><div class="panel-head-left"><span class="panel-icon mint">${icon('layers')}</span><h2>PROJECT COMPLETION</h2></div><span class="severity-badge info">SAMPLE</span></div><div class="inner-pad">${state.projects.slice(0,7).map(p=>`<div class="progress-item"><div class="progress-info"><span>${esc(p.name)}</span><span>${esc(p.progress)}%</span></div><div class="progress-track"><div class="progress-fill" style="--progress:${p.progress}%"></div></div></div>`).join('')}</div></section></div><div class="demo-note">${icon('info')} SERIES AND PERCENTAGES ARE ILLUSTRATIVE. PROJECT AND TASK COUNTS USE YOUR LOCAL DEMO DATA.</div>`}
function projects(){return pageTitle('Workspace / Projects','PROJECT VAULT','Plan, track and manage missions across your workspace.',`<button type="button" class="action-button" data-action="new-project">${icon('plus')} NEW PROJECT</button>`)+`<div class="page-tools"><label class="search-field">${icon('search')}<input id="projectSearch" type="search" placeholder="Search projects..." aria-label="Filter projects"></label><span class="status-chip">${state.projects.length} WORKSPACES</span></div><div class="project-grid" id="projectGrid">${projectCards()}</div><div class="demo-note">${icon('info')} PROJECTS CREATED HERE STAY IN YOUR BROWSER</div>`}
function projectCards(){const q=($('#projectSearch')?.value||'').toLowerCase().trim();const ps=state.projects.filter(p=>(p.name+' '+p.description+' '+p.code).toLowerCase().includes(q));return ps.length?ps.map((p,i)=>`<article class="project-card"><div class="project-top"><span class="project-glyph">${icon(['folder','layers','boxes','rocket'][i%4])}</span><span class="project-code">${esc(p.code)}</span></div><h3>${esc(p.name)}</h3><p>${esc(p.description)}</p><div class="project-bottom"><div class="progress-info"><span>MISSION PROGRESS</span><span>${p.progress}%</span></div><div class="progress-track"><div class="progress-fill" style="--progress:${p.progress}%"></div></div><button type="button" data-action="open-project" data-id="${esc(p.id)}">VIEW TASKS &rarr;</button></div></article>`).join(''):`<div class="empty-state">${icon('search')}<h3>No projects found</h3><p>Try a different search or create a new project.</p></div>`}
function filteredTasks(){const query=state.taskSearch.toLowerCase().trim();return state.tasks.filter(t=>(state.taskFilter==='all'||(state.taskFilter==='done'&&t.status==='Done')||(state.taskFilter==='active'&&t.status!=='Done'))&&(state.projectScope==='all'||t.project===state.projects.find(p=>p.id===state.projectScope)?.name)&&(!query||(t.name+' '+t.project+' '+t.owner).toLowerCase().includes(query)))}
function tasks(){return pageTitle('Workspace / Tasks','MISSION QUEUE','Assign, prioritize and complete your local demo tasks.',`<button type="button" class="action-button" data-action="new-task">${icon('plus')} CREATE TASK</button>`)+`<div class="page-tools"><label class="search-field">${icon('search')}<input id="taskSearch" type="search" placeholder="Search tasks, owners, projects..." value="${esc(state.taskSearch)}" aria-label="Filter tasks"></label><div class="segmented">${[['all','ALL'],['active','ACTIVE'],['done','DONE']].map(([id,name])=>`<button type="button" data-action="task-filter" data-value="${id}" class="${state.taskFilter===id?'selected':''}">${name}</button>`).join('')}</div><select class="pill-select" id="taskProject" aria-label="Filter task project" style="max-width:180px"><option value="all">All Projects</option>${state.projects.map(p=>`<option value="${esc(p.id)}" ${state.projectScope===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></div><section class="panel"><div class="panel-head"><div class="panel-head-left"><span class="panel-icon">${icon('check-square')}</span><h2>QUEST BACKLOG</h2></div><span class="severity-badge info" id="taskResultCount">${filteredTasks().length} RESULTS</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>MISSION</th><th>PROJECT</th><th>ASSIGNEE</th><th>PRIORITY</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody id="taskTable">${taskRows()}</tbody></table></div></section><div class="demo-note">${icon('info')} CHANGES ARE SAVED TO LOCALSTORAGE. NO SERVER IS CONNECTED.</div>`}
function taskRows(){const list=filteredTasks();return list.length?list.map(t=>`<tr><td class="td-primary">${esc(t.name)}</td><td>${esc(t.project)}</td><td>${esc(t.owner)}</td><td><span class="priority-chip ${t.priority.toLowerCase()}">${esc(t.priority)}</span></td><td>${chip(t.status,t.status==='Done'?'done':t.status==='In Progress'?'progress':'')}</td><td><button type="button" class="tiny-button" data-action="task-toggle" data-id="${esc(t.id)}">${t.status==='Done'?'REOPEN':'COMPLETE'}</button></td></tr>`).join(''):`<tr><td colspan="6"><div class="empty-state">No tasks match your filters.</div></td></tr>`}
function team(){return pageTitle('Workspace / Team','THE CREW','Meet your team and invite collaborators to this demo workspace.',`<button type="button" class="action-button" data-action="invite">${icon('user-plus')} INVITE MEMBER</button>`)+`<div class="team-directory">${state.people.map((p,i)=>`<article class="person-card"><img src="${avatar(i+1)}" alt=""><h3>${esc(p.name)}</h3><p>${esc(p.role)}</p><span class="status-text" style="color:${p.presence==='Online'?'var(--mint)':'var(--yellow)'}">&#9679; ${esc(p.presence)}</span></article>`).join('')}</div><div class="demo-note">${icon('info')} INVITES HERE ADD EXAMPLE MEMBERS LOCALLY; NO EMAILS ARE SENT.</div>`}
function security(){return pageTitle('Operations / Security','SECURITY OPERATIONS','A cyber-inspired monitoring layout with sample security telemetry.')+`<div class="health-grid" style="margin-bottom:14px"><div class="health-card"><span>PROTECTED NODES</span><strong style="color:var(--mint)">07 / 08</strong></div><div class="health-card"><span>AVG RESPONSE TIME</span><strong style="color:var(--cyan)">5.2 min</strong></div><div class="health-card"><span>HIGH PRIORITY ALERTS</span><strong style="color:var(--pink)">${SEED_ALERTS.filter(a=>a.level==='high'&&!state.acknowledged.includes(a.id)).length}</strong></div></div><div class="two-up"><section class="panel"><div class="panel-head"><div class="panel-head-left"><span class="panel-icon mint">${icon('globe')}</span><h2>GEO TRAFFIC</h2></div><span class="severity-badge info">DEMO NODES</span></div><div class="large-map"><img src="assets/system-map.svg" alt="Illustrative world traffic map with nodes and network links"/></div><div class="map-legend" style="padding-bottom:18px"><span><i class="severity-dot resolved"></i>Online 7</span><span><i class="severity-dot medium"></i>Degraded 1</span></div></section><section class="panel"><div class="panel-head"><div class="panel-head-left"><span class="panel-icon pink">${icon('bell')}</span><h2>INCIDENT FEED</h2></div><span class="status-chip">CLICK TO ACKNOWLEDGE</span></div>${alertList(true)}</section></div><div class="demo-note">${icon('info')} ALL INCIDENTS AND NODE STATUSES ARE FICTIONAL, FOR UI PRESENTATION ONLY.</div>`}
function reports(){return pageTitle('Workspace / Reports','REPORTING HUB','Export your local project and task records to CSV.',`<button type="button" class="action-button" data-action="report">${icon('download')} EXPORT TASKS</button>`)+`<div class="report-grid"><section class="report-tile">${icon('check-square')}<h3>Task Export</h3><p>All missions, status, priority and owner details.</p><button data-action="download-tasks">DOWNLOAD CSV &rarr;</button></section><section class="report-tile">${icon('folder')}<h3>Project Export</h3><p>Workspace names, codes, descriptions and progress.</p><button data-action="download-projects">DOWNLOAD CSV &rarr;</button></section><section class="report-tile">${icon('users')}<h3>Team Export</h3><p>Directory of members and their current roles.</p><button data-action="download-team">DOWNLOAD CSV &rarr;</button></section></div><div class="panel" style="margin-top:15px"><div class="panel-head"><div class="panel-head-left"><span class="panel-icon">${icon('info')}</span><h2>WHAT IS INCLUDED?</h2></div></div><div class="inner-pad" style="line-height:1.9;color:var(--secondary)">This is a frontend demo. CSV exports contain the example records stored locally in this browser. No account credentials, backend integrations, SOC signals or payment information are connected.</div></div>`}
function settings(){return pageTitle('System / Preferences','SETTINGS','Fine-tune the appearance of your retro cosmic workspace.')+`<section class="panel"><div class="panel-head"><div class="panel-head-left"><span class="panel-icon">${icon('settings')}</span><h2>VISUAL PREFERENCES</h2></div><span class="severity-badge info">LOCAL</span></div><div class="inner-pad"><div class="setting-row"><div><strong>Pixel grid background</strong><p>Show the fine cosmic pixel grid behind the app shell.</p></div><button type="button" class="toggle ${state.showGrid?'on':''}" data-action="grid-toggle" role="switch" aria-checked="${state.showGrid}" aria-label="Pixel grid background"></button></div><div class="setting-row"><div><strong>Motion and transitions</strong><p>Keep hover animations and soft interface transitions active.</p></div><button type="button" class="toggle ${state.motion?'on':''}" data-action="motion-toggle" role="switch" aria-checked="${state.motion}" aria-label="Motion and transitions"></button></div><div class="setting-row"><div><strong>Reset demo content</strong><p>Restore original project, task and team examples.</p></div><button type="button" class="action-button danger" data-action="reset-data">${icon('refresh')} RESET CONTENT</button></div></div></section><div class="panel" style="margin-top:14px"><div class="panel-head"><div class="panel-head-left"><span class="panel-icon cyan">${icon('lock')}</span><h2>PRIVACY & DATA</h2></div></div><div class="inner-pad" style="font-size:12px;line-height:1.8;color:var(--secondary)">Everything in this version runs in your browser. Example changes are saved using localStorage. No login, server, real-time sync or actual monitoring is active. Visual assets are original and not copied from the reference websites.</div></div>`}
function render(){
  const views={overview,analytics,projects,tasks,team,security,reports,settings};
  const view=$('#view');view.innerHTML=(views[state.page]||overview)();
  document.title='QUESTBOARD OPS | '+routeNames[state.page];
  $$('.nav-item').forEach(el=>{const active=el.dataset.route===state.page;el.classList.toggle('active',active);active?el.setAttribute('aria-current','page'):el.removeAttribute('aria-current')});
  const count=state.tasks.filter(t=>t.status!=='Done').length;$('#taskBadge').textContent=fmtCount(count);
  if($('#chartCanvas'))drawChart();
}
function navigate(page){if(!routeNames[page])page='overview';state.page=page;state.taskSearch='';if(window.location.hash!=='#/'+page)history.pushState(null,'','#/'+page);render();closeMobile();closeSearch();closeNotifications();window.scrollTo({top:0,behavior:'instant'})}
function renderDate(){const now=new Date();const day=$('#displayDate');const time=$('#displayTime');if(day){day.textContent=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric'}).format(now).toUpperCase();time.textContent=new Intl.DateTimeFormat('en-US',{hour:'2-digit',minute:'2-digit'}).format(now)}}
function drawChart(){const el=$('#chartCanvas');if(!el)return;
  const d=Number(state.chartRange);const n=d===30?15:d===14?14:7;
  const factor=state.chartProject==='all'?1:.42+(state.projects.findIndex(p=>p.id===state.chartProject)%6)*.055;
  const src=[36,66,42,53,45,73,66,81,69,57,53,55,58,90,67,74,80,93,87,91,81,76,70,88,94,102,90,107,95,105];
  const created=Array.from({length:n},(_,i)=>Math.round((src[(i+(d===30?0:2))%src.length]+(i%4-2)*5)*factor));
  const done=created.map((v,i)=>Math.max(9,Math.round(v*(.66+(i%3)*.06))));
  const traffic=created.map((v,i)=>Math.min(114,Math.round(v*.52+24+Math.sin(i*.8)*14)));
  const plot={x:39,y:17,w:819,h:190}, max=120, xStep=plot.w/n, base=plot.y+plot.h;
  const sy=(val)=>base-val/max*plot.h;
  let svg=`<svg viewBox="0 0 880 242" role="img" aria-label="Illustrative tasks created, tasks completed and team activity in ${d} days"><defs><linearGradient id="barA" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#bc8aff"/><stop offset="1" stop-color="#6e50ba"/></linearGradient><linearGradient id="barB" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#d3ff9d"/><stop offset="1" stop-color="#93d980"/></linearGradient></defs>`;
  for(let y=0;y<=4;y++){const val=y*30;const yy=sy(val);svg+=`<line x1="${plot.x}" y1="${yy}" x2="${plot.x+plot.w}" y2="${yy}" stroke="#36375a" opacity=".68" stroke-width="1"/><text x="27" y="${yy+4}" text-anchor="end" fill="#aaa7ca" font-family="monospace" font-size="11">${val}</text>`}
  for(let i=0;i<=n;i++){const x=plot.x+i*xStep;svg+=`<line x1="${x}" y1="${plot.y}" x2="${x}" y2="${base}" stroke="#343254" opacity=".48"/>`}
  const bw=Math.max(5,Math.min(18,xStep*.23));
  for(let i=0;i<n;i++){const center=plot.x+xStep*(i+.5),h1=base-sy(created[i]),h2=base-sy(done[i]);const sample=`${created[i]} created / ${done[i]} completed`;
    svg+=`<rect x="${center-bw-2}" y="${sy(created[i])}" width="${bw}" height="${h1}" fill="url(#barA)"><title>Day ${i+1}: ${sample}</title></rect><rect x="${center+2}" y="${sy(done[i])}" width="${bw}" height="${h2}" fill="url(#barB)"><title>Day ${i+1}: ${sample}</title></rect>`}
  const coords=traffic.map((v,i)=>[plot.x+xStep*(i+.5),sy(v)]);
  svg+=`<polyline points="${coords.map(x=>x.join(',')).join(' ')}" fill="none" stroke="#71e8ee" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round"/>`;
  for(let i=0;i<n;i++){const [x,y]=coords[i];svg+=`<circle cx="${x}" cy="${y}" r="3.8" fill="#79e8ef" stroke="#16203b" stroke-width="1.2"><title>Day ${i+1}: team activity ${traffic[i]}</title></circle>`}
  const now=new Date();for(let i=0;i<n;i++){if((n===14&&i%2!==0)||(n===15&&i%2!==0))continue;const date=new Date(now.getTime()-(n-i-1)*(d===30?2:1)*86400000),label=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric'}).format(date);svg+=`<text x="${plot.x+xStep*(i+.5)}" y="${base+19}" text-anchor="middle" fill="#a9a4d0" font-family="monospace" font-size="10">${label}</text>`}
  svg+='</svg>';el.innerHTML=svg;
}
function toast(msg,error=false){const root=$('#toastRoot');const div=document.createElement('div');div.className='toast'+(error?' error':'');div.innerHTML=icon(error?'circle-alert':'check-circle')+'<span>'+esc(msg)+'</span>';root.appendChild(div);setTimeout(()=>{div.remove()},4300)}
function newModal(kind){
  const options=state.projects.map(p=>`<option value="${esc(p.name)}">${esc(p.name)}</option>`).join('');
  const defs={
    'new-project':{name:'NEW PROJECT',description:'Launch a new workspace mission.',fields:`<label class="field">PROJECT NAME<input name="name" required maxlength="65" placeholder="e.g. Cosmic Commerce" autofocus></label><label class="field">DESCRIPTION<textarea name="description" maxlength="220" placeholder="What will your team build?"></textarea></label>`},
    'new-task':{name:'CREATE TASK',description:'Add another mission to the queue.',fields:`<label class="field">TASK TITLE<input name="name" required maxlength="100" placeholder="e.g. Ship dashboard v1" autofocus></label><label class="field">PROJECT<select name="project" required>${options}</select></label><label class="field">PRIORITY<select name="priority"><option>Medium</option><option>Low</option><option>High</option><option>Critical</option></select></label><label class="field">ASSIGNEE<select name="owner">${state.people.map(p=>`<option value="${esc(p.name)}">${esc(p.name)}</option>`).join('')}</select></label>`},
    'invite':{name:'INVITE MEMBER',description:'Demo mode: this adds a local member; no email will be sent.',fields:`<label class="field">FULL NAME<input name="name" required maxlength="75" placeholder="e.g. Taylor Moon" autofocus></label><label class="field">EMAIL (OPTIONAL)<input type="email" name="email" placeholder="taylor@example.com"></label><label class="field">ROLE<input name="role" required maxlength="80" placeholder="e.g. UX Researcher"></label>`},
    'reset-data':{name:'RESET DEMO DATA?',description:'This restores the original projects, tasks, team and acknowledged alerts on this browser.',fields:`<p>Any edits made in this local demo will be replaced with the original example content.</p>`}
  };
  const def=defs[kind];if(!def)return;
  $('#modalRoot').innerHTML=`<div class="modal-backdrop" data-action="backdrop"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle"><div class="modal-head"><div><div class="crumb">// QUESTBOARD OPS</div><h2 id="modalTitle">${def.name}</h2><p>${def.description}</p></div><button type="button" class="modal-close" data-action="close-modal" aria-label="Close dialog">${icon('x')}</button></div><form id="activeForm" data-form="${kind}"><div class="form-grid">${def.fields}</div><div class="form-actions"><button type="button" class="action-button secondary" data-action="close-modal">CANCEL</button><button type="submit" class="action-button ${kind==='reset-data'?'danger':''}">${kind==='reset-data'?'RESET NOW':'CONFIRM '+(kind==='new-task'?'TASK':kind==='new-project'?'PROJECT':'MEMBER')}</button></div></form></section></div>`;
  const field=$('#activeForm [autofocus]');if(field)field.focus();else $('#modalRoot button')?.focus();
}
function closeModal(){$('#modalRoot').innerHTML=''}
function submitModal(kind,form){const data=new FormData(form);
  if(kind==='new-project'){
    const name=String(data.get('name')||'').trim(),description=String(data.get('description')||'').trim();
    if(!name)return;
    if(state.projects.some(p=>p.name.toLowerCase()===name.toLowerCase())){toast('Project with this name already exists.',true);return}
    const id='p'+Date.now();state.projects.unshift({id,name,code:'NEW-'+String(state.projects.length+1).padStart(3,'0'),description:description||'A brand new mission for the team.',progress:0});
    closeModal();persistAndRerender('Project added to your workspace.');navigate('projects');
  }else if(kind==='new-task'){
    const name=String(data.get('name')||'').trim(),project=String(data.get('project')||''),owner=String(data.get('owner')||''),priority=String(data.get('priority')||'Medium');if(!name||!state.projects.some(p=>p.name===project))return;
    state.tasks.unshift({id:'t'+Date.now(),name,project,owner,priority,status:'To Do'});closeModal();persistAndRerender('Mission added to task backlog.');navigate('tasks');
  }else if(kind==='invite'){
    const name=String(data.get('name')||'').trim(),role=String(data.get('role')||'').trim();if(!name||!role)return;
    if(state.people.some(p=>p.name.toLowerCase()===name.toLowerCase())){toast('Member with this name already exists.',true);return}
    state.people.push({name,role,presence:'Invited locally',tag:'Member'});closeModal();persistAndRerender('Demo member added. No invitation email was sent.');navigate('team');
  }else if(kind==='reset-data'){
    state.projects=structuredClone(SEED_PROJECTS);state.tasks=structuredClone(SEED_TASKS);state.people=structuredClone(SEED_PEOPLE);state.acknowledged=[];
    state.taskFilter='all';state.taskSearch='';state.projectScope='all';state.chartProject='all';closeModal();persistAndRerender('Demo data reset.');navigate('overview');
  }
}
function csvRow(v){const val=String(v??'');return '"'+val.replace(/"/g,'""')+'"'}
function downloadCSV(type){let rows=[],columns=[];
  if(type==='tasks'){columns=['Task','Project','Owner','Priority','Status'];rows=state.tasks.map(t=>[t.name,t.project,t.owner,t.priority,t.status])}
  if(type==='projects'){columns=['Project','Code','Description','Progress (%)'];rows=state.projects.map(p=>[p.name,p.code,p.description,p.progress])}
  if(type==='team'){columns=['Name','Role','Presence','Team'];rows=state.people.map(p=>[p.name,p.role,p.presence,p.tag])}
  const contents='\ufeff'+[columns,...rows].map(r=>r.map(csvRow).join(',')).join('\r\n');const blob=new Blob([contents],{type:'text/csv;charset=utf-8;'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='questboard-'+type+'-'+new Date().toISOString().slice(0,10)+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);toast('CSV downloaded: '+type+'.');
}
function closeMobile(){$('#sidebar').classList.remove('open');$('#mobileOverlay').hidden=true;$('#menuButton').setAttribute('aria-expanded','false')}
function closeNotifications(){$('#notificationPanel').hidden=true;$('#notificationButton').setAttribute('aria-expanded','false')}
function closeSearch(){$('#searchPopover').hidden=true}
function showSearch(){const v=$('#globalSearch').value.trim().toLowerCase();let results=[];
  if(!v){results=[...Object.entries(routeNames).map(([page,label])=>({name:label,desc:'Go to '+label,type:'page',ref:page}))].slice(0,6)}
  else{
    results.push(...Object.entries(routeNames).filter(([,name])=>name.toLowerCase().includes(v)).map(([ref,name])=>({name,desc:'Page',type:'page',ref})));
    results.push(...state.projects.filter(p=>(p.name+' '+p.description).toLowerCase().includes(v)).map(p=>({name:p.name,desc:'Project',type:'project',ref:p.id})));
    results.push(...state.tasks.filter(t=>(t.name+' '+t.owner+' '+t.project).toLowerCase().includes(v)).map(t=>({name:t.name,desc:'Task / '+t.project,type:'task',ref:t.id})));
    results.push(...state.people.filter(p=>(p.name+' '+p.role).toLowerCase().includes(v)).map(p=>({name:p.name,desc:'Team / '+p.role,type:'person',ref:p.name})));
  }
  const panel=$('#searchPopover');panel.hidden=false;panel.innerHTML=`<div class="search-caption">${v?'SEARCH RESULTS':'QUICK NAVIGATION'} / ${Math.min(results.length,8)} SHOWN</div>${results.length?results.slice(0,8).map(x=>`<button type="button" class="search-hit" data-action="search-jump" data-type="${x.type}" data-ref="${esc(x.ref)}">${icon(x.type==='page'?'grid':x.type==='project'?'folder':x.type==='task'?'check-square':'users')}<span><strong>${esc(x.name)}</strong><small>${esc(x.desc)}</small></span></button>`).join(''):`<div class="empty-state" style="padding:22px">No matching records</div>`}`
}
function showNotifications(){const panel=$('#notificationPanel'),isOpen=!panel.hidden;panel.hidden=isOpen;$('#notificationButton').setAttribute('aria-expanded',String(!isOpen));if(isOpen)return;panel.innerHTML=`<h4>INBOX / ALERTS</h4>${SEED_ALERTS.slice(0,3).map(a=>`<div class="notification-line"><span class="severity-dot ${a.level}"></span><div><strong>${esc(a.message)}</strong><small>${esc(a.time)} / example notification</small></div></div>`).join('')}<button class="action-button secondary" data-route="security" style="width:100%;margin-top:9px">VIEW SECURITY OPS</button>`}
function refreshTaskTable(){const tb=$('#taskTable');if(tb)tb.innerHTML=taskRows();const count=$('#taskResultCount');if(count)count.textContent=filteredTasks().length+' RESULTS'}
function handleAction(btn,e){const action=btn.dataset.action;
  if(['new-project','new-task','invite','reset-data'].includes(action))return newModal(action);
  if(action==='close-modal')return closeModal();
  if(action==='backdrop'){if(e.target.classList.contains('modal-backdrop'))closeModal();return}
  if(action==='report'||action==='download-tasks')return downloadCSV('tasks');
  if(action==='download-projects')return downloadCSV('projects');
  if(action==='download-team')return downloadCSV('team');
  if(action==='profile')return toast('Signed in as Alex Rivera (demo workspace).');
  if(action==='task-filter'){state.taskFilter=btn.dataset.value;$$('[data-action="task-filter"]').forEach(x=>x.classList.toggle('selected',x===btn));refreshTaskTable();return}
  if(action==='task-toggle'){const t=state.tasks.find(x=>x.id===btn.dataset.id);if(!t)return;t.status=t.status==='Done'?'To Do':'Done';persistAndRerender('Task status updated.');return}
  if(action==='open-project'){state.projectScope=btn.dataset.id;state.taskFilter='all';navigate('tasks');return}
  if(action==='alert'){const id=btn.dataset.id;const index=state.acknowledged.indexOf(id);if(index<0)state.acknowledged.push(id);else state.acknowledged.splice(index,1);persistAndRerender(index<0?'Alert acknowledged (demo only).':'Alert restored.');return}
  if(action==='grid-toggle'){state.showGrid=!state.showGrid;local.set('qb-cosmic-grid',String(state.showGrid));applyPrefs();render();toast('Pixel grid '+(state.showGrid?'enabled.':'disabled.'));return}
  if(action==='motion-toggle'){state.motion=!state.motion;local.set('qb-cosmic-motion',String(state.motion));applyPrefs();render();toast('Motion '+(state.motion?'enabled.':'disabled.'));return}
  if(action==='search-jump'){const type=btn.dataset.type,ref=btn.dataset.ref;$('#globalSearch').value='';closeSearch();if(type==='page')return navigate(ref);if(type==='project'){state.projectScope=ref;return navigate('tasks')};if(type==='task'){const query=state.tasks.find(t=>t.id===ref)?.name||'';navigate('tasks');state.taskSearch=query;render();return};return navigate('team')}
}
function events(){
  document.addEventListener('click',e=>{
    const nav=e.target.closest('[data-route]');if(nav){e.preventDefault();navigate(nav.dataset.route);return}
    const action=e.target.closest('[data-action]');if(action){if(action.dataset.action==='backdrop'&&e.target!==action)return;e.preventDefault();handleAction(action,e);return}
    if(!e.target.closest('.top-search-wrap'))closeSearch();
    if(!e.target.closest('.popover-anchor'))closeNotifications();
  });
  document.addEventListener('input',e=>{
    if(e.target.id==='globalSearch')return showSearch();
    if(e.target.id==='projectSearch'){$('#projectGrid').innerHTML=projectCards();return}
    if(e.target.id==='taskSearch'){state.taskSearch=e.target.value;refreshTaskTable()}
  });
  document.addEventListener('change',e=>{
    if(e.target.id==='chartRange'){state.chartRange=e.target.value;drawChart()}
    if(e.target.id==='chartProject'){state.chartProject=e.target.value;drawChart()}
    if(e.target.id==='taskProject'){state.projectScope=e.target.value;refreshTaskTable()}
  });
  document.addEventListener('submit',e=>{if(e.target.id==='activeForm'){e.preventDefault();submitModal(e.target.dataset.form,e.target)}});
  document.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('#globalSearch').focus();showSearch()}
    if(e.key==='Escape'){closeModal();closeSearch();closeNotifications();closeMobile();$('#globalSearch').blur()}
    if(e.key==='Enter'&&document.activeElement===$('#globalSearch')){const hit=$('#searchPopover .search-hit');if(hit)hit.click()}
  });
  $('#menuButton').addEventListener('click',()=>{const isOpen=!$('#sidebar').classList.contains('open');$('#sidebar').classList.toggle('open',isOpen);$('#mobileOverlay').hidden=!isOpen;$('#menuButton').setAttribute('aria-expanded',String(isOpen))});
  $('#mobileOverlay').addEventListener('click',closeMobile);
  $('#notificationButton').addEventListener('click',e=>{e.stopPropagation();showNotifications()});
  $('#globalSearch').addEventListener('focus',showSearch);
  window.addEventListener('popstate',()=>{const route=location.hash.slice(2);if(routeNames[route]){state.page=route;render()}});
  window.addEventListener('hashchange',()=>{const route=location.hash.slice(2);if(routeNames[route]&&route!==state.page){state.page=route;render()}});
}
function start(){applyPrefs();hydrateIcons();const page=location.hash.slice(2);state.page=routeNames[page]?page:'overview';events();renderDate();render();setInterval(renderDate,30000)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
