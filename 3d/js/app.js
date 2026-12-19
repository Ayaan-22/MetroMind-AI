/* MetroMind City Studio — application controls and experiment telemetry. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id), E = globalThis.MetroEngine;
  const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const escape = text => String(text).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const names = {freebuild:'Free Build Canvas',downtown:'Downtown','rush-hour':'Downtown rush hour',manhattan:'Manhattan Quarter',recursive:'The Labyrinth',maze:'The Labyrinth',terrain:'Highland District',perlin:'Highland District',empty:'A Blank Canvas',corridor:'The Long Way',spiral:'Spiral District',rooms:'Connected Quarters',cross:'The Crossroads',random:'Uncharted City',snake:'Serpentine District',grid:'The Grid'};
  const descriptions = {
    astar:['HEURISTIC SEARCH','Optimal*','Balances the journey so far with the distance ahead. A smart starting point for city routing.','f(n) = g(n) + w · h(n)'],
    dijkstra:['UNIFORM COST','Optimal','Follows the lowest travel cost. Finds the cheapest route across every kind of terrain.','f(n) = g(n)'],
    bidir:['TWO-WAY SEARCH','Optimal','Two searches meet in the middle. Exact reverse costs keep weighted streets honest.','min(g_forward + g_reverse)'],
    dstar:['INCREMENTAL SEARCH','Adaptive','Remembers its previous work and repairs the route when your city changes.','rhs(s) = min(c(s,s′) + g(s′))'],
    theta:['ANY-ANGLE SEARCH','Flexible','Connects visible points for natural, direct journeys. Every segment checks obstacles.','g(n) = g(parent) + line cost'],
    jps:['JUMP POINT SEARCH','Optimal*','Skips ahead on uniform streets. Uses A* on weighted or elevated terrain for safe routes.','f(n) = g(n) + w · h(n)'],
    greedy:['BEST-FIRST SEARCH','Exploratory','Heads toward the destination first. A fast explorer that can miss a cheaper journey.','f(n) = h(n)'],
    bfs:['BREADTH-FIRST SEARCH','Fewest moves','Explores outward one street at a time. Minimizes moves rather than weighted travel cost.','First in → first out'],
    dfs:['DEPTH-FIRST SEARCH','Exploratory','Follows a branch to its end before backtracking. Watch it unravel a complex labyrinth.','Last in → first out']
  };
  let grid = new E.Grid(30).generate('downtown',2084), city = null, search = null, learner = null;
  let playing = false, training = false, learning = false, tool = 'view', preset = 'downtown', layer = 'search';
  let orbit = false, light = 'dusk', journal = [], pulse = [], comparisons = [], runRecords = [], announced = false;
  let accumulator = 0, lastFrame = 0, lastUI = 0, pendingEdits = new Set(), editTimer = null, endpointChanged = false;
  let policyResult = null, comparisonToken = 0, reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let editing=false,brushSize=1,buildUndo=[],buildRedo=[],strokeBefore=null,strokeChanged=false,strokeLast=null,strokeLimitReported=false;
  const panelPins={'control-panel':false,'analytics-panel':false},panelFocus={'control-panel':null,'analytics-panel':null};
  const rushHour = E.rushHour;
  const appearance = () => globalThis.MetroTheme?.colors() || { ...rushHour.colors, background:'#0e1420', road:'#28364f', wall:'#516283' };
  const requestedPhase = globalThis.location ? new URLSearchParams(globalThis.location.search).get(rushHour.preset) : null;
  let mobilePanel='control-panel';
  let compassAngle=null,compassLabel='';
  let sidebarCollapsed=false;
  try{sidebarCollapsed=localStorage.getItem('metromind-sidebar-collapsed')==='true';}catch{}
  const settings = {quality:'balanced',traffic:!reducedMotion,reducedMotion,landscape:true,particles:true};
  const tools = [['view','move','Orbit city','V'],['wall','city','Add building','1'],['start','pin','Place origin','2'],['goal','flag','Place destination','3'],['erase','erase','Erase','4'],['highway','road','Highway · 0.5×','5'],['traffic','traffic','Traffic · 3×','6'],['mud','terrain','Mud · 10×','7'],['raise','plus','Raise elevation','8'],['lower','minus','Lower elevation','9'],['road','road','Draw street','P']];
  const setText = (id,value) => { $(id).textContent = value; };
  function log(message,type='info') {
    journal.push({time:new Date().toLocaleTimeString('en-GB',{hour12:false}),message,type});
    if(journal.length>250)journal.shift();
    setText('log-count',journal.length);
    $('activity-log').innerHTML=journal.slice().reverse().map(x=>`<div class="log-entry ${x.type==='warn'?'warn':''}"><time>${x.time}</time>${escape(x.message)}</div>`).join('');
  }
  function message(text,notify=false,type='info') {setText('status-message',text);if(notify)toast(text,type);}
  function toast(text,type='info') {const el=document.createElement('div');el.className='toast'+(type==='warn'?' warn':'');el.innerHTML=icon(type==='warn'?'help':'check')+`<span>${escape(text)}</span>`;$('toasts').append(el);setTimeout(()=>el.remove(),4200);}
  function setState(text) {setText('state-label',text);setText('footer-status',text==='Ready'?'ENGINE READY':text.toUpperCase());$('state-dot').style.background=playing||training?'var(--accent)':text==='No route'?'var(--amber)':'#556d9a';}
  function setRunButton(){const active=learning?training:playing;$('run-btn').innerHTML=icon(active?'pause':'play')+`<span>${learning?(active?'Pause training':'Train agent'):(active?'Pause simulation':'Run simulation')}</span><kbd>␣</kbd>`;$('run-btn').setAttribute('aria-label',learning?(active?'Pause training':'Train agent'):(active?'Pause simulation':'Run simulation'));}
  function options(){return {diagonal:$('diagonal').checked,heuristic:$('heuristic').value,weight:Number($('weight').value)};}
  function makeSearch(){search=new E.SearchSession(grid,$('algorithm').value,options());pulse=[];announced=false;policyResult=null;if(search.note){log(search.note);message(search.note);}return search;}
  function placeFloatingControls(){
    const bar=$('map-commandbar'),searchControls=$('command-search'),learningControls=$('command-learning'),speedControls=$('command-speed'),environment=$('map-environment');
    const controlsVisible=document.body.classList.contains('controls-open'),focused=document.body.classList.contains('immersive');
    if(controlsVisible){
      if(searchControls.parentElement!==$('algorithm-slot'))$('algorithm-slot').append(searchControls);
      if(speedControls.parentElement!==$('speed-slot'))$('speed-slot').append(speedControls);
      if(environment.parentElement!==$('environment-slot'))$('environment-slot').append(environment);
    }else{
      if(searchControls.parentElement!==bar)bar.insertBefore(searchControls,learningControls);
      if(speedControls.parentElement!==bar)bar.append(speedControls);
      if(environment.parentElement!==$('viewport'))$('viewport').append(environment);
    }
    bar.hidden=controlsVisible||focused;
    environment.hidden=editing||focused;
  }
  function syncQuickControls(){
    $('command-search').hidden=learning;$('command-learning').hidden=!learning;
    $('quick-diagonal').checked=$('diagonal').checked;$('quick-replan').checked=$('live-replan').checked;$('quick-episodes').value=$('episodes').value;
    updateSpeed();
    placeFloatingControls();
  }
  function updateSpeed(){
    const input=$('speed'),value=Number(input.value),min=Number(input.getAttribute('min')),max=Number(input.getAttribute('max'));
    input.style.setProperty('--range-fill',Math.max(0,Math.min(100,(value-min)/(max-min)*100))+'%');
    const unit=value===1?'step':'steps';input.setAttribute('aria-valuetext',value+' '+unit+' per second');setText('speed-value',value+' '+unit+'/s');
  }
  function changeSearchSettings(id){
    if(id==='diagonal'&&learner){training=false;learner=null;policyResult=null;clearLearningStats();}
    syncQuickControls();resetSearch('Search settings updated.');refreshLayer();
  }
  function updateAlgorithm(){const key=$('algorithm').value,d=descriptions[key];setText('algorithm-type',d[0]);setText('algorithm-badge',d[1]);setText('algorithm-description',d[2]);setText('algorithm-formula',d[3]);setText('footer-algorithm',E.algorithms[key].name.toUpperCase());const disabled=['bfs','dfs','dijkstra','bidir','dstar'].includes(key);$('heuristic').disabled=disabled;$('weight').disabled=disabled;globalThis.MetroSelect?.sync();}
  function resetSearch(text='Path cleared. Your city is ready for a new journey.',quiet=false){playing=false;search=null;policyResult=null;pulse=[];announced=false;city?.setSearch(new Set(),new Set(),null);setState('Ready');setRunButton();renderStats();drawPulse();drawMinimap();if(text)message(text);if(!quiet)log(text);}
  function selectTab(value){if(value===learning)return;playing=false;training=false;learning=value;document.body.classList.toggle('learning-mode',value);$('tab-search').classList.toggle('active',!value);$('tab-learning').classList.toggle('active',value);$('tab-search').setAttribute('aria-selected',String(!value));$('tab-learning').setAttribute('aria-selected',String(value));$('search-settings').hidden=value;$('learning-settings').hidden=!value;$('rl-results').hidden=!value;$('nav-learning').classList.toggle('active',value);syncQuickControls();setRunButton();setState('Ready');city?.setSearch(value?new Set():search?.visited||new Set(),value?new Set():search?.frontier||new Set(),value?policyResult?.path||null:search?.path||null);refreshLayer();renderStats();drawMinimap();drawPulse();}
  function setTerrainPalette(open,restoreFocus=false){const visible=!!open&&!editing;$('terrain-palette').hidden=!visible;$('tools-expand').setAttribute('aria-expanded',String(visible));if(!visible&&!editing&&['highway','traffic','mud','raise','lower','road'].includes(tool))selectTool('view');if(restoreFocus)$('tools-expand').focus();}
  function selectTool(value){tool=value;document.querySelectorAll('[data-tool]').forEach(b=>{b.classList.toggle('active',b.dataset.tool===value);b.setAttribute('aria-pressed',String(b.dataset.tool===value));});if(!editing&&['highway','traffic','mud','raise','lower','road'].includes(value))setTerrainPalette(true);else if(!editing)setTerrainPalette(false);city?.setTool(value);if(value!=='view')message(`${tools.find(t=>t[0]===value)[2]}. Click or drag across the city to edit.`);updateBuilder();}
  function refreshLayer(){if(!city)return;const learned=learning&&learner&&learner.version===grid.version;city.setLearningValues(learned?learner.heat:null,learned?learner.counts:null);if(learned&&($('heatmap').checked||$('policy-arrows').checked)){city.setLayer('policy',{heat:learner.heat,showHeat:$('heatmap').checked,policy:$('policy-arrows').checked?learner.policy:null});}else city.setLayer(layer,{heat:[],policy:null});}
  function flushEdits(){clearTimeout(editTimer);editTimer=null;if(!pendingEdits.size)return;const changes=Array.from(pendingEdits);pendingEdits.clear();city?.updateCells(changes);
    const hadSearch=!!search,wasPlaying=playing||!!search?.done;training=false;learner=null;policyResult=null;clearLearningStats();
    if(hadSearch&&$('live-replan').checked&&!endpointChanged){search.replan(changes);announced=false;playing=wasPlaying;pulse=[];log(`${search.algorithm==='dstar'?'Incremental repair':'Route recalculation'} · ${changes.length} edited cells.`);message(playing?'The city changed. Finding a new way through.':'City updated. Resume or step to repair the route.');}
    else {resetSearch(endpointChanged?'Journey endpoints updated. Ready to find a new route.':'City updated. Press play to explore.',true);}
    endpointChanged=false;setRunButton();syncGridInfo();renderSearch();refreshLayer();drawMinimap();
  }
  function paint(index,event){if(tool==='view'||!grid.valid(index))return;let changed=false;const active=event?.shiftKey?'erase':tool;
    if(active==='start'||active==='goal'){const field=active==='start'?'start':'goal',other=active==='start'?'goal':'start';if(index===grid[other]||index===grid[field])return;const previous=grid[field];grid.set(index,0);grid[field]=index;grid.version++;pendingEdits.add(previous);endpointChanged=true;changed=true;}
    else if(active==='raise'||active==='lower'){if(grid.freeBuild&&!grid.developed[index])return;changed=grid.set(index,grid.types[index],grid.elevations[index]+(active==='raise'?.5:-.5));}
    else if(active==='erase'&&grid.freeBuild)changed=grid.set(index,1,0,false);
    else changed=grid.set(index,({wall:1,erase:0,road:0,highway:2,traffic:3,mud:4})[active]);
    if(changed){pendingEdits.add(index);if(!editTimer)editTimer=setTimeout(flushEdits,85);}
  }
  function updateBuilder(){
    document.body.classList.toggle('free-building',editing);document.body.classList.toggle('free-world',!!grid.freeBuild);
    $('builder-workspace').hidden=!editing;$('free-build-btn').setAttribute('aria-pressed',String(editing));
    if(editing)setTerrainPalette(false);$('free-build-btn').classList.toggle('active',editing);syncQuickControls();
    $('build-undo').disabled=!buildUndo.length;$('build-redo').disabled=!buildRedo.length;
    setText('build-area',grid.size+' × '+grid.size+' · auto-grow');
    $('grid-size').disabled=editing;
    document.querySelectorAll('[data-build-tool]').forEach(button=>{const value=button.dataset.buildTool,selected=value==='road'?['road','highway','traffic','mud'].includes(tool):tool===value;button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));});
    if(['road','highway','traffic','mud'].includes(tool))$('build-surface').value=tool;
    city?.setBrush(brushSize);city?.setGridGuides($('grid-guides').checked);globalThis.MetroSelect?.sync();
  }
  function finishBuildStroke(){
    if(strokeBefore&&strokeChanged){buildUndo.push(strokeBefore);if(buildUndo.length>30)buildUndo.shift();buildRedo=[];}
    strokeBefore=null;strokeChanged=false;strokeLast=null;strokeLimitReported=false;
    flushEdits();updateBuilder();
  }
  function cancelBuildQueue(){clearTimeout(editTimer);editTimer=null;pendingEdits.clear();strokeBefore=null;strokeLast=null;strokeChanged=false;strokeLimitReported=false;}
  function startFreeBuild(){
    if(editing){stopFreeBuild();return;}
    flushEdits();setTerrainPalette(false);editing=true;grid.enableFreeBuild(true);preset=grid.preset;buildUndo=[];buildRedo=[];
    city?.setEditor(true,{brushSize,showGrid:$('grid-guides').checked});city?.setGrid(grid);selectTool('road');
    resetSearch('',true);refreshLayer();syncGridInfo();updateBuilder();closeDrawers();
    setText('build-help',`You are editing this city. Draw beyond the edge, or choose New canvas to start fresh. Limit: ${E.limits.freeBuild} × ${E.limits.freeBuild} blocks.`);
    message('Free Build is active. Drag to draw streets, place buildings, and expand the canvas.');log('Free Build editor opened.');
  }
  function stopFreeBuild(){finishBuildStroke();editing=false;city?.setEditor(false);selectTool('view');updateBuilder();message('Build complete. Your layout is ready to simulate.');log('Free Build editor closed.');}
  function newFreeCanvas(){
    finishBuildStroke();buildUndo.push(grid.serialize());if(buildUndo.length>30)buildUndo.shift();buildRedo=[];cancelBuildQueue();
    grid=new E.Grid(30).enableFreeBuild(false);preset='freebuild';editing=true;learner=null;clearLearningStats();comparisons=[];comparisonToken++;
    city?.setEditor(true,{brushSize,showGrid:$('grid-guides').checked});city?.setGrid(grid);selectTool('road');resetSearch('',true);refreshLayer();syncGridInfo();updateBuilder();closeDrawers();
    setText('build-help',`Draw a street between the two pins. Unbuilt ground is not a road. Your canvas expands as you draw (up to ${E.limits.freeBuild} × ${E.limits.freeBuild} blocks).`);
    message('Blank Free Build canvas ready. Draw a road connecting origin and destination.');log('Blank Free Build canvas created.');
  }
  function restoreBuild(snapshot){
    cancelBuildQueue();grid=E.Grid.fromJSON(snapshot);if(!grid.freeBuild)grid.enableFreeBuild(true);preset=grid.preset;editing=true;learner=null;clearLearningStats();comparisons=[];comparisonToken++;
    city?.setEditor(true,{brushSize,showGrid:$('grid-guides').checked});city?.setGrid(grid);resetSearch('',true);refreshLayer();syncGridInfo();updateBuilder();
  }
  function undoBuild(){finishBuildStroke();if(!buildUndo.length)return;buildRedo.push(grid.serialize());restoreBuild(buildUndo.pop());message('Build stroke undone.');}
  function redoBuild(){finishBuildStroke();if(!buildRedo.length)return;const snapshot=buildRedo.pop();buildUndo.push(grid.serialize());restoreBuild(snapshot);message('Build stroke restored.');}
  function paintWorld(point,event={}){
    if(!editing||tool==='view'||!point||!Number.isFinite(point.x)||!Number.isFinite(point.z))return;
    const cell=grid.worldToCell(point.x,point.z),center={x:grid.originX+cell.col+.5,z:grid.originZ+cell.row+.5};
    if(strokeLast&&((tool==='start'||tool==='goal')||(center.x===strokeLast.x&&center.z===strokeLast.z)))return;
    if(!strokeBefore)strokeBefore=grid.serialize();
    const previousVersion=grid.version,wasPlaying=playing,hadSearch=!!search;let grew=false;
    const radius=tool==='start'||tool==='goal'?0:(brushSize-1)/2,targets=[];
    // A corner bridge keeps diagonal freehand strokes connected for 4-way search.
    if(strokeLast&&center.x!==strokeLast.x&&center.z!==strokeLast.z&&['road','highway','traffic','mud'].includes(tool))targets.push({x:center.x,z:strokeLast.z});
    targets.push(center);
    for(const target of targets)for(let dz=-radius;dz<=radius;dz++)for(let dx=-radius;dx<=radius;dx++){
      const x=target.x+dx,z=target.z+dz;let hit=grid.worldToCell(x,z);
      if(!hit.inBounds){if(tool==='erase'||event.shiftKey)continue;try{const growth=grid.expandToWorld(x,z);grew=grew||growth.changed;hit=grid.worldToCell(x,z);}catch(error){if(!strokeLimitReported){strokeLimitReported=true;toast(error.message,'warn');setText('build-help',error.message);}continue;}}
      paint(hit.index,event);
    }
    strokeLast=center;strokeChanged=strokeChanged||grid.version!==previousVersion;
    if(grew){
      clearTimeout(editTimer);editTimer=null;pendingEdits.clear();endpointChanged=false;search=null;playing=training=false;learner=null;policyResult=null;clearLearningStats();announced=false;pulse=[];comparisons=[];
      city?.setGrid(grid);refreshLayer();
      if(hadSearch&&wasPlaying&&$('live-replan').checked){makeSearch();playing=true;setState('Exploring');}else{city?.setSearch(new Set(),new Set(),null);setState('Ready');}
      setRunButton();syncGridInfo();renderStats();drawMinimap();drawPulse();log('Free Build canvas expanded to '+grid.size+' × '+grid.size+'.');
    }
    updateBuilder();
  }
  function hoverWorld(point,event){
    if(!point){$('cell-tooltip').hidden=true;return;}const hit=grid.worldToCell(point.x,point.z);
    if(hit.inBounds&&grid.developed[hit.index]){hover(hit.index,event);return;}
    setText('hover-coordinates','X '+point.x.toFixed(1)+' · Z '+point.z.toFixed(1));
    if(tool==='view'||!event){$('cell-tooltip').hidden=true;return;}
    const element=$('cell-tooltip'),rect=$('viewport').getBoundingClientRect();element.hidden=false;element.innerHTML='UNBUILT GROUND<small>Draw a street or place a building.</small>';element.style.left=Math.max(12,Math.min(rect.width-210,event.clientX-rect.left+17))+'px';element.style.top=Math.max(50,Math.min(rect.height-70,event.clientY-rect.top+15))+'px';
  }
  function hover(index,event){if(index<0){$('cell-tooltip').hidden=true;setText('hover-coordinates',`${grid.size} × ${grid.size} CITY GRID`);return;}const r=(index/grid.size|0)+1,c=index%grid.size+1;setText('hover-coordinates',`BLOCK ${String(r).padStart(2,'0')} · AVE ${String(c).padStart(2,'0')}`);if(tool==='view'||!event){$('cell-tooltip').hidden=true;return;}const el=$('cell-tooltip'),rect=$('viewport').getBoundingClientRect();el.hidden=false;el.innerHTML=`${E.terrain[grid.types[index]].name.toUpperCase()} · ${r}, ${c}<small>${grid.types[index]===1?'Impassable':E.terrain[grid.types[index]].cost+'× travel cost'}${grid.elevations[index]?' · elevation '+grid.elevations[index].toFixed(1):''}</small>`;el.style.left=Math.max(52,Math.min(rect.width-150,event.clientX-rect.left+16))+'px';el.style.top=Math.max(45,Math.min(rect.height-70,event.clientY-rect.top-30))+'px';}
  function syncGridInfo(){syncRushHourControls();const n=grid.size,buildings=grid.types.reduce((a,t,i)=>a+(t===1&&(!grid.freeBuild||grid.developed[i])),0),walkable=grid.count-grid.types.reduce((a,t)=>a+(t===1),0);setText('city-name',names[preset]||'Imported District');setText('scene-grid-label',`${grid.count.toLocaleString()} NODES`);setText('city-seed','SEED '+grid.seed);setText('minimap-size',`${n} × ${n}`);setText('walkable-label',walkable);setText('building-label',buildings+' buildings');setText('scene-grid-label',`${grid.count.toLocaleString()} NODES`);const sizeSelect=$('grid-size');if(sizeSelect.options&&!Array.from(sizeSelect.options).some(option=>option.value===String(n))){const option=document.createElement('option');option.value=String(n);option.textContent=n+' × '+n+' (custom)';sizeSelect.append(option);}sizeSelect.value=String(n);$('seed').value=grid.seed;document.querySelectorAll('[data-preset]').forEach(b=>b.classList.toggle('active',b.dataset.preset===preset));setText('origin-label',coordinates(grid.start));setText('goal-label',coordinates(grid.goal));setText('hover-coordinates',`${n} × ${n} CITY GRID`);globalThis.MetroSelect?.sync();updateBuilder();}
  function coordinates(index){if(grid.freeBuild){const point=grid.cellToWorld(index);return 'X '+point.x.toFixed(1)+' · Z '+point.z.toFixed(1);}return `BLOCK ${String((index/grid.size|0)+1).padStart(2,'0')} · AVE ${String(index%grid.size+1).padStart(2,'0')}`;}
  function syncRushHourControls() {
    const phase = grid.trafficPhase;
    $('rush-hour-controls').hidden = !phase;
    $('grid-size').disabled = Boolean(phase);
    if (!phase) return;
    $('rush-hour-phase').value = phase;
    setText('rush-hour-description', rushHour.phases[phase].description);
  }

  function positionRushHourTools() {
    const panel = $('map-environment');
    const viewport = $('viewport');
    const belowPanel = grid.trafficPhase && panel.parentElement === viewport && !panel.hidden
      ? panel.offsetTop + panel.offsetHeight + 10
      : 0;
    viewport.style.setProperty('--rush-hour-tools-top', (belowPanel || 0) + 'px');
  }

  function updateRushHourReadout(path, cost, done) {
    if (!grid.trafficPhase) return;
    setText('rush-hour-result', path
      ? rushHour.summary(cost, rushHour.distance(path, node => ({ r: node / grid.size | 0, c: node % grid.size })))
      : done ? 'No route found' : '');
  }

  function changeRushHourPhase(phase) {
    flushEdits();
    if (!grid.setTrafficPhase(phase)) return;
    comparisons = [];
    comparisonToken++;
    training = false;
    learner = null;
    clearLearningStats();
    selectTab(false);
    city?.setGrid(grid);
    refreshLayer();
    syncRushHourControls();
    search = null;
    finishSearch();
  }
  function generate(value = preset, newSeed = false, phase = 'clear') {
    if (value === 'freebuild' || (editing && value === 'empty')) { newFreeCanvas(); return; }
    finishBuildStroke();
    cancelBuildQueue();
    playing = training = false;
    preset = value;
    comparisons = [];
    comparisonToken++;
    const isRushHour = value === rushHour.preset;
    const size = isRushHour ? rushHour.size : Math.min(E.limits.grid, Number($('grid-size').value) || grid.size);
    const seed = newSeed ? Math.floor(Math.random() * 999999) + 1 : Math.max(1, Math.min(999999, Number($('seed').value) || 2084));
    if (isRushHour && editing) stopFreeBuild();
    grid = new E.Grid(size).generate(preset, seed);
    if (editing) grid.enableFreeBuild(true);
    if (isRushHour) {
      grid.setTrafficPhase(phase);
      $('diagonal').checked = false;
      syncQuickControls();
      setLighting('dusk');
      selectTab(false);
    }
    buildUndo = [];
    buildRedo = [];
    learner = null;
    clearLearningStats();
    city?.setGrid(grid);
    refreshLayer();
    resetSearch('', true);
    syncGridInfo();
    renderStats();
    drawMinimap();
    message('A new city. A new set of possibilities. Press play to explore.');
    log(`${names[preset] || preset} generated · ${size} × ${size} · seed ${seed}.`);
    closeDrawers();
    if (isRushHour) finishSearch();
  }
  function toggleRun(){flushEdits();if(learning){toggleTraining();return;}if(playing){playing=false;setState('Paused');message('Paused. Step through each decision or resume the journey.');log('Search paused.');}else{if(!search||search.done)makeSearch();playing=true;accumulator=0;setState('Exploring');message('Exploring the city, one decision at a time.');log(`${E.algorithms[search.algorithm].name} started · ${options().diagonal?'8':'4'} directions.`);closeDrawers();}setRunButton();renderStats();}
  function finishSearch(){if(learning){toast('Switch to Pathfinding to finish a search.');return;}flushEdits();if(!search||search.done)makeSearch();playing=false;search.finish();renderSearch();setRunButton();}
  function stepSearch(){if(learning){if(!learner)makeLearner();training=false;learner.train(1);renderLearning();setRunButton();return;}flushEdits();playing=false;if(!search)makeSearch();if(!search.done){search.step();renderSearch();if(!search.done)setState('Paused');}setRunButton();}
  function backSearch(){playing=false;training=false;if(search&&search.cursor){search.back();announced=false;renderSearch();setState('Reviewing');message('Reviewing an earlier decision. Resume to replay the search.');}setRunButton();}
  function seekHistory(){if(!search)return;playing=false;const target=Number($('history').value);while(search.cursor>target)search.back();while(search.cursor<target&&!search.done)search.step();announced=false;renderSearch();setState('Reviewing');setRunButton();}
  function renderSearch(){if(!search){renderStats();return;}if(!learning)city?.setSearch(search.visited,search.frontier,search.path);pulse.push([search.visited.size,search.frontier.size]);if(pulse.length>180)pulse.shift();
    if(search.done&&!announced){announced=true;playing=false;const found=!!search.path;setState(found?'Route found':'No route');message(found?`A way through. ${search.path.length} route vertices, ${search.cost.toFixed(2)} travel cost.`:'No route connects these endpoints. Remove a building or move the destination.');log(found?`${E.algorithms[search.algorithm].name} completed · ${search.expanded} explored · cost ${search.cost.toFixed(2)} · ${search.elapsed.toFixed(2)} ms.`:'No route found between the current endpoints.',found?'info':'warn');if(found)runRecords.push({algorithm:search.algorithm,visited:search.visited.size,frontier:search.frontier.size,path:search.path.length,cost:search.cost,ms:search.elapsed,seed:grid.seed,size:grid.size});setRunButton();}
    renderStats();drawMinimap();drawPulse();
  }
  function renderStats(){const s=learning?null:search,visited=s?.visited.size||0,walkable=grid.count-grid.types.reduce((a,t)=>a+(t===1),0),path=learning?(policyResult?.reached?policyResult.path:null):s?.path,cost=learning?policyResult?.cost:s?.cost;const coverage=Math.min(100,visited/Math.max(1,walkable)*100);updateRushHourReadout(path,cost,s?.done);
    $('stat-visited').innerHTML=visited.toLocaleString()+`<small>/ ${grid.count.toLocaleString()}</small>`;setText('stat-frontier',s?.frontier.size||0);setText('stat-path',path?path.length:'—');setText('stat-cost',path?Number(cost).toFixed(1):'—');$('stat-time').innerHTML=(s?.elapsed||0).toFixed(1)+'<small>ms</small>';$('stat-coverage').innerHTML=coverage.toFixed(1)+'<small>%</small>';$('coverage-bar').style.width=coverage+'%';document.body.classList.toggle('has-search',!!(visited||path));
    const cursor=s?.cursor||0,total=s?.history.length||0;setText('history-label',`STEP ${String(cursor).padStart(3,'0')} / ${String(total).padStart(3,'0')}`);$('history').max=Math.max(1,total);$('history').value=cursor;$('history').disabled=!total;$('back-btn').disabled=learning||!cursor;setText('playback-label',learning?(training?'AGENT IS LEARNING':'REINFORCEMENT LEARNING'):playing?'DISCOVERING THE WAY':s?.done?(s.path?'JOURNEY COMPLETE':'NO ROUTE FOUND'):cursor?'SEARCH PLAYBACK':'READY TO EXPLORE');setText('route-badge',learning&&policyResult?.reached?'POLICY FOUND':s?.done?(s.path?'CONNECTED':'NO ROUTE'):playing?'EXPLORING':cursor?'IN PROGRESS':'NOT STARTED');}
  function drawMinimap(canvas=$('minimap'),route=learning?policyResult?.path:search?.path,visited=learning?null:search?.visited,frontier=learning?null:search?.frontier){const x=canvas.getContext('2d'),w=canvas.width,h=canvas.height,n=grid.size;const palette=appearance();x.fillStyle=palette.background;x.fillRect(0,0,w,h);const cell=Math.min((w-24)/n,(h-18)/n),ox=(w-n*cell)/2,oy=(h-n*cell)/2,colors=[palette.road,palette.wall,palette.visited,'#8e7750','#71624e'];for(let i=0;i<grid.count;i++){if(grid.freeBuild&&!grid.developed[i])continue;x.fillStyle=colors[grid.types[i]];if(grid.queueVehicles(i))x.fillStyle=palette.delay;else if(visited?.has(i))x.fillStyle=palette.visited;if(frontier?.has(i))x.fillStyle=palette.delay;x.fillRect(ox+(i%n)*cell,oy+(i/n|0)*cell,Math.max(1,cell-.5),Math.max(1,cell-.5));}if(route?.length){x.strokeStyle=palette.route;x.lineWidth=Math.max(1.2,cell*.42);x.lineJoin='round';x.beginPath();route.forEach((i,k)=>{const px=ox+(i%n+.5)*cell,py=oy+((i/n|0)+.5)*cell;k?x.lineTo(px,py):x.moveTo(px,py);});x.stroke();}[[grid.start,palette.route],[grid.goal,palette.closure]].forEach(([i,color])=>{x.fillStyle=color;x.beginPath();x.arc(ox+(i%n+.5)*cell,oy+((i/n|0)+.5)*cell,Math.max(2.4,cell*.65),0,Math.PI*2);x.fill();});}
  function drawPulse(){const c=$('pulse-chart'),x=c.getContext('2d'),w=c.width,h=c.height;x.clearRect(0,0,w,h);const data=learning?learner?.rewards||[]:pulse.map(v=>v[0]),second=learning?[]:pulse.map(v=>v[1]);setText('chart-title',learning?'REWARD CONVERGENCE':'SEARCH PULSE');setText('chart-value',learning?`${learner?.episodes||0} episodes`:`${search?.cursor||0} steps`);$('chart-key').innerHTML=learning?'<i></i> Episode reward':'<i></i> Explored <i></i> Frontier';if(data.length<2){x.strokeStyle='#566e9a30';x.lineWidth=1;x.beginPath();x.moveTo(0,h-12);x.lineTo(w,h-12);x.stroke();return;}const all=data.concat(second),min=Math.min(0,...all),max=Math.max(1,...all),span=max-min||1;const line=(values,color,fill)=>{x.beginPath();values.forEach((v,i)=>{const px=i/(values.length-1)*w,py=h-10-(v-min)/span*(h-20);i?x.lineTo(px,py):x.moveTo(px,py);});x.strokeStyle=color;x.lineWidth=2;x.stroke();if(fill){x.lineTo(w,h);x.lineTo(0,h);x.closePath();const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,appearance().route+'1f');g.addColorStop(1,appearance().route+'00');x.fillStyle=g;x.fill();}};line(data,appearance().route,true);if(second.length)line(second,appearance().delay,false);}
  function makeLearner(){learner=new E.QLearner(grid,{alpha:Number($('alpha').value),gamma:Number($('gamma').value),epsilon:Number($('epsilon').value),decay:Number($('decay').value),maxSteps:Number($('max-steps').value),diagonal:$('diagonal').checked});policyResult=null;refreshLayer();return learner;}
  function toggleTraining(){if(training){training=false;setState('Paused');log('Agent training paused.');}else{validateLearning();if(!learner)makeLearner();if(learner.episodes>=Number($('episodes').value)){makeLearner();}training=true;playing=false;city?.setPath(null);setState('Learning');log(`Q-learning started · target ${$('episodes').value} episodes.`);message('Learning through the city. Each journey makes the next decision a little wiser.');closeDrawers();}setRunButton();}
  function validateLearning(){[['episodes',10,100000,3000],['max-steps',10,10000,900],['batch-size',1,100,10],['epsilon',.01,1,1]].forEach(([id,min,max,fallback])=>{const v=Number($(id).value);$(id).value=String(Math.max(min,Math.min(max,Number.isFinite(v)?v:fallback)));});}
  function clearLearningStats(){city?.setLearningValues(null,null);['rl-episodes','rl-success'].forEach(id=>setText(id,'0'));setText('rl-reward','—');setText('rl-epsilon',Number($('epsilon').value).toFixed(3));setText('training-percent','0%');$('training-progress').value=0;}
  function renderLearning(){if(!learner)return;const max=Number($('episodes').value),last=learner.rewards.slice(-50),avg=last.reduce((a,b)=>a+b,0)/Math.max(1,last.length);setText('rl-episodes',learner.episodes.toLocaleString());setText('rl-epsilon',learner.epsilon.toFixed(3));setText('rl-reward',avg.toFixed(1));setText('rl-success',learner.successes.toLocaleString());setText('training-percent',Math.min(100,Math.round(learner.episodes/max*100))+'%');$('training-progress').max=max;$('training-progress').value=learner.episodes;refreshLayer();drawPulse();renderStats();if(learner.episodes>=max&&training){training=false;setRunButton();setState('Trained');message(`Training complete. ${learner.episodes.toLocaleString()} episodes, ${learner.successes.toLocaleString()} successful explorations. Test the learned policy.`);log(`Training complete · ${learner.episodes} episodes · avg reward ${avg.toFixed(1)}.`);toast('Training complete. Test what the agent learned.');}}
  function testPolicy(){training=false;setRunButton();if(!learner?.episodes){toast('Train the agent first, then test its policy.','warn');return;}if(learner.version!==grid.version){learner=null;toast('The city changed. Train a new policy first.','warn');return;}policyResult=learner.rollout();city?.setPath(policyResult.path);drawMinimap();renderStats();if(policyResult.reached){setState('Policy found');message(`The agent found its own way. Cost ${policyResult.cost.toFixed(2)}; learned policies do not guarantee optimality.`);log(`Learned policy reached destination · ${policyResult.path.length} cells.`);}else{setState('Keep learning');message(`The policy explored ${policyResult.path.length} cells, then stalled. Increase episodes or exploration and train again.`);log('Policy test stalled before destination. More training may help.','warn');toast('The agent needs more practice. Its partial route is shown.','warn');}}
  function download(filename,content,type){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast(filename+' downloaded.');}
  function csv(rows){return rows.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');}
  function exportCSV(){const rows=comparisons.length?comparisons:runRecords;if(!rows.length){toast('Run or compare algorithms to collect statistics first.','warn');return;}download('metromind-results.csv',csv([['algorithm','explored','frontier','path_vertices','travel_cost','compute_ms','seed','grid_size'],...rows.map(r=>[E.algorithms[r.algorithm]?.name||r.algorithm,r.visited,r.frontier||0,r.path,Number.isFinite(r.cost)?r.cost.toFixed(4):'',r.ms.toFixed(4),r.seed??grid.seed,r.size??grid.size])]),'text/csv;charset=utf-8');}
  function exportJSON(){download('metromind-city.json',JSON.stringify(grid.serialize(),null,2),'application/json');}
  function exportLog(){download('metromind-journal.txt','MetroMind City Studio\n'+journal.map(x=>`[${x.time}] ${x.message}`).join('\n'),'text/plain;charset=utf-8');}
  let lastFocus=null;
  function showModal(title,html,wide=false){globalThis.MetroSelect?.closeAll();comparisonToken++;playing=training=false;setRunButton();if(search&&!search.done)setState('Paused');lastFocus=document.activeElement;setText('modal-title',title);$('modal-content').innerHTML=html;$('modal').style.width=wide?'min(900px, calc(100vw - 32px))':'';if(!$('modal').open)$('modal').showModal();closeDrawers();globalThis.MetroSelect?.init($('modal'));}
  function closeModal(){globalThis.MetroSelect?.closeAll();comparisonToken++;$('modal').close();lastFocus?.focus();}
  function showExport(){showModal('Take your work with you.',`<p>Save a reproducible city, analyze experiment results, or keep a record of the decisions along the way.</p><div class="modal-grid"><button class="action-card" data-action="export-json">${icon('city')}<strong>City layout</strong><small>Terrain, elevation, endpoints, and generation seed. Ready to reopen.</small><span class="filetype">JSON · FULL WORKSPACE</span></button><button class="action-card" data-action="export-csv">${icon('chart')}<strong>Experiment results</strong><small>Explored nodes, route cost, length, and execution time.</small><span class="filetype">CSV · SPREADSHEET READY</span></button><button class="action-card" data-action="export-log">${icon('clock')}<strong>Simulation journal</strong><small>A timestamped record of this session's experiments.</small><span class="filetype">TXT · ACTIVITY LOG</span></button></div>`);}
  function showMaps(){const maps=[['empty','Blank canvas','Start with open streets'],['downtown','Downtown','Clustered city blocks'],['rush-hour','Downtown rush hour','Compare clear streets and peak queues'],['manhattan','Manhattan','An ordered street network'],['recursive','Recursive maze','A winding, carved labyrinth'],['corridor','Corridor','Long connected passageways'],['spiral','Spiral','A route that winds inward'],['rooms','Rooms','Connected open quarters'],['cross','Crossroads','Divided urban sectors'],['random','Random city','A seeded urban scatter'],['snake','Serpentine','Switchbacks and long streets'],['grid','City grid','Regular blocks and avenues'],['terrain','Highlands','Elevation and weighted ground']];showModal('A different kind of city.',`<p>Every world uses your grid size and seed. Regenerate a preset to make your experiments reproducible.</p><div class="map-choice-grid">${maps.map(([key,name,desc])=>`<button class="map-choice" data-map="${key}"><b>${name}</b><small>${desc}</small></button>`).join('')}</div>`);}
  function showHelp(){const keys=[['Space','Run / pause search or training'],['S','Advance one search step'],['B','Step backward through history'],['F','Advance history / search'],['R','Reset the current path'],['X','Compare all nine algorithms'],['T','Switch to agent learning'],['G','Hide / show map controls'],['E','Open / close Free Build'],['P','Draw a street in Free Build'],['Ctrl+Z / Ctrl+Y','Undo / redo a build stroke'],['V','Orbit the city'],['1–4','Building · origin · goal · erase'],['5–7','Highway · traffic · mud'],['8 / 9','Raise / lower ground'],['Shift + draw','Temporarily erase'],['C','Choose a blank city'],['Esc','Close a dialog or drawer']];showModal('Make yourself at home.',`<p>Drag to orbit. Pinch or scroll to zoom; use two fingers or right-drag to pan. In Free Build, choose Navigate to move around, then Road or Building to draw. The minimap gives you a different perspective.</p><div class="shortcut-grid">${keys.map(([k,d])=>`<div class="shortcut-row"><span>${d}</span><kbd>${k}</kbd></div>`).join('')}</div>`);}
  function showLayers(){showModal('Read the city differently.',`<p>Choose what the ground reveals. Your architecture and journey remain in view.</p><div class="modal-grid">${[['base','city','Architecture','Clean streets and a detailed city.'],['search','route','Search activity','Explored cells and the active frontier.'],['cost','terrain','Terrain costs','Highway 0.5× · traffic 3× · mud 10×.']].map(([key,ic,title,desc])=>`<button class="action-card" data-layer="${key}">${icon(ic)}<strong>${title}${layer===key?' ✓':''}</strong><small>${desc}</small></button>`).join('')}</div><p style="margin:20px 0 0">The Learning tab offers Q-value heatmaps and policy arrows after training.</p>`);}
  function showWorkspaceMenu(){showModal('Your city workspace.',`<div class="modal-grid">${[['freebuild','road','Free Build','Draw roads, place buildings and expand the canvas.'],['simulation','route','Simulation','Algorithms, terrain and city generation.'],['learning','brain','Learning','Train an agent and explore its policy.'],['layers','layers','Map layers','Architecture, terrain costs and search activity.'],['display','settings','Display','Lighting, motion and rendering quality.'],['focus','focus','Focus on the city','Hide the interface. Press G or Escape to return.'],['help','help','Help & shortcuts','City navigation and keyboard controls.']].map(([key,ic,title,desc])=>`<button class="action-card" data-workspace="${key}">${icon(ic)}<strong>${title}</strong><small>${desc}</small></button>`).join('')}</div>`);}
  function showSettings(){
    showModal('Display',`<div class="display-settings"><label class="field-label" for="lighting-setting">City lighting</label><div class="select-wrap compact"><select id="lighting-setting"><option value="day">Daylight</option><option value="dusk">Blue hour</option><option value="night">Night</option></select>${icon('chevron')}</div><label class="field-label" for="quality-setting">Rendering quality</label><div class="select-wrap compact"><select id="quality-setting"><option value="high">High · crisp shadows, full resolution</option><option value="balanced">Balanced · lighter rendering</option><option value="low">Performance · no shadows</option></select>${icon('chevron')}</div><label class="toggle-row"><span>Street traffic<small>Decorative vehicles follow passable streets.</small></span><input type="checkbox" id="traffic-setting" role="switch" ${settings.traffic?'checked':''}><i></i></label><label class="toggle-row"><span>Q-value landscape<small>Live training columns: height shows |Q|; amber is positive, violet is negative.</small></span><input type="checkbox" id="landscape-setting" role="switch" ${settings.landscape?'checked':''}><i></i></label><label class="toggle-row"><span>Floating particles<small>Coloured lights drift above the district.</small></span><input type="checkbox" id="particles-setting" role="switch" ${settings.particles?'checked':''}><i></i></label><label class="toggle-row"><span>Reduced motion<small>Pause the camera, vehicles, particles and route dot.</small></span><input type="checkbox" id="motion-setting" role="switch" ${settings.reducedMotion?'checked':''}><i></i></label><label class="toggle-row"><span>Automatic orbit<small>A slow, changing perspective of the district.</small></span><input type="checkbox" id="orbit-setting" role="switch" ${orbit?'checked':''}><i></i></label><p class="settings-note">Everything runs in this browser. The standalone HTML includes its 3D engine and assets, so you can explore offline.</p></div>`);
    $('lighting-setting').value=light;$('lighting-setting').onchange=e=>setLighting(e.target.value);$('quality-setting').value=settings.quality;globalThis.MetroSelect?.sync($('modal'));
    $('quality-setting').onchange=e=>{settings.quality=e.target.value;city?.setQuality(settings.quality);};
    $('traffic-setting').onchange=e=>{settings.traffic=e.target.checked;city?.setTraffic(settings.traffic);};
    $('landscape-setting').onchange=e=>{settings.landscape=e.target.checked;city?.setLandscape(settings.landscape);refreshLayer();};
    $('particles-setting').onchange=e=>{settings.particles=e.target.checked;city?.setParticles(settings.particles);};
    $('motion-setting').onchange=e=>{settings.reducedMotion=e.target.checked;document.body.classList.toggle('reduced-motion',settings.reducedMotion);if(city){city.reducedMotion=settings.reducedMotion;city.setTraffic(settings.traffic);city.setParticles(settings.particles);city.setLandscape(settings.landscape);city.setOrbit(orbit);refreshLayer();}};
    $('orbit-setting').onchange=e=>setOrbit(e.target.checked);
  }
  async function compare(){flushEdits();if(learning)selectTab(false);showModal('Nine minds. One city.',`<p>Running every algorithm on the same city, endpoints, and movement settings.</p><div class="comparison-loading"><span class="loading-mark" style="margin:35px auto"></span></div>`,true);comparisons=[];const token=comparisonToken,snapshot=E.Grid.fromJSON(grid.serialize()),searchOptions=options(),results=[];
    for(const algorithm of Object.keys(E.algorithms)){await new Promise(resolve=>setTimeout(resolve,0));if(token!==comparisonToken||!$('modal').open)return;const s=new E.SearchSession(snapshot,algorithm,searchOptions);s.finish();results.push({algorithm,visited:s.visited.size,frontier:s.frontier.size,path:s.path?.length||0,cost:s.path?s.cost:Infinity,ms:s.elapsed,route:s.path,note:s.note,seed:snapshot.seed,size:snapshot.size});}comparisons=results;
    const reachable=comparisons.filter(r=>r.path),cheapest=Math.min(...reachable.map(r=>r.cost)),fewest=Math.min(...reachable.map(r=>r.visited)),maxNodes=Math.max(1,...comparisons.map(r=>r.visited)),minMS=Math.min(...reachable.map(r=>r.ms));const minCostRow=reachable.find(r=>r.cost===cheapest),minNodesRow=reachable.find(r=>r.visited===fewest);
    $('modal-content').innerHTML=`<div class="comparison-intro"><span>${grid.size} × ${grid.size} grid · same terrain · ${$('diagonal').checked?'8':'4'} directions</span><div class="comparison-summary">${minCostRow?`<span>Lowest cost · ${E.algorithms[minCostRow.algorithm].short}</span><span>Fewest explored · ${E.algorithms[minNodesRow.algorithm].short}</span>`:'<span>No route exists in this city</span>'}</div></div><div class="compare-grid">${comparisons.map((r,i)=>`<article class="compare-card ${r.path&&Math.abs(r.cost-cheapest)<.0001?'winner':''}"><h3>${E.algorithms[r.algorithm].short}<span>${r.path&&Math.abs(r.cost-cheapest)<.0001?'LOWEST COST':r.path&&r.visited===fewest?'FEWEST NODES':''}</span></h3><canvas id="compare-map-${i}" width="240" height="105" aria-label="${escape(E.algorithms[r.algorithm].name)} route"></canvas><div class="compare-values"><span><b>${r.visited}</b>EXPLORED</span><span><b>${r.path?r.cost.toFixed(1):'—'}</b>COST</span><span><b>${r.ms.toFixed(1)}</b>MS</span></div><div class="compare-bar"><i style="width:${r.visited/maxNodes*100}%"></i></div><small>${r.path?(r.note||(r.algorithm==='bfs'?'Fewest moves; terrain costs differ.':r.algorithm==='dfs'||r.algorithm==='greedy'?'Does not guarantee the lowest cost.':'Weighted route through the same city.')):'No reachable route.'}</small></article>`).join('')}</div><div class="comparison-footer"><p>Timing measures algorithm work in this browser. Theta* uses any-angle segments; BFS minimizes moves. Compare their objectives as well as their numbers. JPS uses A* on weighted terrain.</p><button class="button export-button" data-action="export-csv">${icon('download')}Download comparison</button></div>`;comparisons.forEach((r,i)=>drawMinimap($('compare-map-'+i),r.route,null,null));log('Nine-algorithm comparison complete.');}
  function saveCity(){try{localStorage.setItem('metromind-city-studio',JSON.stringify(grid.serialize()));toast('City saved in this browser.');log('City saved to local workspace.');}catch{message('Browser storage is unavailable. Downloading your city instead.');exportJSON();}}
  function loadMenu(){let saved=false;try{saved=!!localStorage.getItem('metromind-city-studio');}catch{}showModal('Return to a world.',`<p>Open a City Studio layout, the original 3D format, or a v11 grid export. Rectangular v11 grids retain their layout with blocked padding.</p><div class="modal-grid"><button class="action-card" data-action="import-file">${icon('upload')}<strong>Import a city</strong><small>Choose a JSON layout from your device.</small><span class="filetype">3D + V11 SUPPORTED</span></button><button class="action-card" data-action="load-local" ${saved?'':'disabled'}>${icon('save')}<strong>Saved workspace</strong><small>${saved?'Continue from your last local save.':'No city has been saved in this browser yet.'}</small><span class="filetype">LOCAL BROWSER STORAGE</span></button><button class="action-card" data-action="new-city">${icon('plus')}<strong>Start fresh</strong><small>A new downtown district, full of possibility.</small><span class="filetype">NEW CITY</span></button></div>`);}
  function importCity(content){try{const imported=E.Grid.fromJSON(content);flushEdits();playing=training=false;cancelBuildQueue();grid=imported;preset=grid.preset;editing=!!grid.freeBuild;buildUndo=[];buildRedo=[];city?.setEditor(editing,{brushSize,showGrid:$('grid-guides').checked});learner=null;search=null;policyResult=null;clearLearningStats();comparisons=[];city?.setGrid(grid);selectTool(editing?'road':'view');refreshLayer();resetSearch('',true);syncGridInfo();renderStats();drawMinimap();closeModal();const text=grid.importNote||'Your city is ready. Welcome back.';message(text);toast(text);log('City layout imported. '+grid.importNote);}catch(error){toast(error.message||'This city layout could not be opened.','warn');}}
  function setCamera(value){city?.setCamera(value);document.querySelectorAll('[data-camera]').forEach(b=>b.classList.toggle('active',b.dataset.camera===value));setText('view-name',({isometric:'PERSPECTIVE',top:'TOP-DOWN',street:'STREET LEVEL'})[value]);}
  function setLighting(value){
    if(!['day','dusk','night'].includes(value))return;
    light=value;city?.setMode(light);document.querySelectorAll('[data-light]').forEach(button=>button.classList.toggle('active',button.dataset.light===light));
    const field=$('lighting-setting');if(field){field.value=light;globalThis.MetroSelect?.sync(field);}
  }
  function updateCompass(){
    const bearing=city?.getBearing?.(),button=$('compass');
    button.disabled=!Number.isFinite(bearing);
    if(button.disabled)return;
    const angle=((bearing%360)+360)%360,label=String(Math.round(angle)%360).padStart(3,'0')+'°';
    if(angle!==compassAngle){$('compass-needle').style.transform=`rotate(${-angle}deg)`;compassAngle=angle;}
    if(label!==compassLabel){setText('compass-bearing',label);button.title=`Bearing ${label} · Reset north`;button.setAttribute('aria-label',`Camera bearing ${label}. Reset bearing to north.`);compassLabel=label;}
  }
  function setOrbit(value){orbit=value;city?.setOrbit(value);$('orbit-btn').classList.toggle('active',value);$('orbit-btn').setAttribute('aria-pressed',String(value));}
  function syncSidebar(){
    const visible=!sidebarCollapsed&&innerWidth>570&&!document.body.classList.contains('immersive'),button=$('sidebar-toggle'),rail=$('workspace-sidebar');
    document.body.classList.toggle('sidebar-collapsed',sidebarCollapsed);rail.inert=!visible;rail.setAttribute('aria-hidden',String(!visible));
    button.disabled=innerWidth<=570;button.setAttribute('aria-expanded',String(visible));button.setAttribute('aria-label',visible?'Hide sidebar':'Show sidebar');button.title=visible?'Hide sidebar':'Show sidebar';
  }
  function toggleSidebar(){
    sidebarCollapsed=!sidebarCollapsed;
    try{localStorage.setItem('metromind-sidebar-collapsed',String(sidebarCollapsed));}catch{}
    syncSidebar();requestAnimationFrame(resize);
  }
  function syncDrawers(){
    syncSidebar();
    const narrow=innerWidth<=820||(innerWidth<=1024&&globalThis.innerHeight<=500),focused=document.body.classList.contains('immersive');
    if(!$(mobilePanel).classList.contains('open'))mobilePanel=$('control-panel').classList.contains('open')?'control-panel':'analytics-panel';
    const visible={};
    for(const id of ['control-panel','analytics-panel']){
      const panel=$(id),open=panel.classList.contains('open'),suspended=narrow&&open&&mobilePanel!==id,pin=id==='control-panel'?'pin-controls':'pin-insights',name=id==='control-panel'?'controls':'insights';
      panel.classList.toggle('pinned',panelPins[id]);panel.classList.toggle('mobile-front',narrow&&open&&!suspended);panel.classList.toggle('mobile-suspended',suspended);
      visible[id]=open&&!suspended&&!focused;panel.setAttribute('aria-hidden',String(!visible[id]));
      $(pin).setAttribute('aria-pressed',String(panelPins[id]));$(pin).setAttribute('aria-label',(panelPins[id]?'Unpin ':'Pin ')+name);$(pin).title=panelPins[id]?'Allow '+name+' to close automatically':'Keep '+name+' open';
      document.body.classList.toggle(name+'-pinned',panelPins[id]);document.body.classList.toggle(name+'-open',visible[id]);
    }
    [['nav-simulation',visible['control-panel']],['nav-learning',visible['control-panel']&&learning],['toggle-analytics',visible['analytics-panel']]].forEach(([id,open])=>$(id).setAttribute('aria-expanded',String(open)));
    $('nav-simulation').classList.toggle('active',visible['control-panel']);
    $('toggle-analytics').classList.toggle('active',visible['analytics-panel']);
    $('drawer-backdrop').hidden=!narrow||focused||!Object.keys(visible).some(id=>visible[id]&&!panelPins[id]);
    placeFloatingControls();
  }
  function closeDrawers(restoreFocus=true){
    globalThis.MetroSelect?.closeAll();let focus=null;
    for(const id of ['control-panel','analytics-panel'])if(!panelPins[id]&&$(id).classList.contains('open')){$(id).classList.remove('open');focus=panelFocus[id];}
    syncDrawers();if(restoreFocus&&focus)focus.focus();
  }
  function closePanel(id){
    panelPins[id]=false;$(id).classList.remove('open');syncDrawers();
    (panelFocus[id]||$(id==='control-panel'?'nav-simulation':'toggle-analytics')).focus();
  }
  function togglePanelPin(id){
    panelPins[id]=!panelPins[id];if(panelPins[id]){$(id).classList.add('open');mobilePanel=id;}syncDrawers();
  }
  function openDrawer(id){
    const was=$(id).classList.contains('open')&&!$(id).classList.contains('mobile-suspended'),trigger=document.activeElement;
    setTerrainPalette(false);globalThis.MetroSelect?.closeAll();
    for(const other of ['control-panel','analytics-panel'])if(other!==id&&!panelPins[other])$(other).classList.remove('open');
    if(was&&!panelPins[id]){$(id).classList.remove('open');syncDrawers();trigger?.focus();return;}
    document.body.classList.remove('immersive');$('restore-map-ui').hidden=true;$('fullscreen-btn').setAttribute('aria-pressed','false');
    panelFocus[id]=trigger;mobilePanel=id;$(id).classList.add('open');syncDrawers();$(id==='control-panel'?'close-controls':'close-analytics').focus();
  }
  function immersive(){const focused=document.body.classList.toggle('immersive');closeDrawers(false);$('restore-map-ui').hidden=!focused;$('fullscreen-btn').setAttribute('aria-pressed',String(focused));requestAnimationFrame(resize);}
  function resize(){const el=$('viewport');city?.resize(el.clientWidth,el.clientHeight);}
  function syncViewportHeight(){
    const height=globalThis.visualViewport?.height||globalThis.innerHeight||document.body.clientHeight;
    if(Number.isFinite(height)&&height>0)document.body.style.setProperty('--app-height',height+'px');
  }
  tools.forEach(([key,ic,title,shortcut],i)=>{const b=document.createElement('button'),advanced=i>=5;b.className=advanced?'terrain-tool':'map-tool'+(i===0?' active':'');b.dataset.tool=key;b.dataset.tooltip=`${title} · ${shortcut}`;b.setAttribute('aria-label',title);b.setAttribute('aria-pressed',String(i===0));const cost=({road:'1× cost',highway:'0.5× cost',traffic:'3× cost',mud:'10× cost',raise:'+0.5 height',lower:'−0.5 height'})[key];b.innerHTML=icon(ic)+(advanced?`<span class="tool-copy"><span class="tool-name">${title.split(' · ')[0]}</span><small class="tool-cost">${cost} · ${shortcut}</small></span>`:'');b.onclick=()=>selectTool(key);$(advanced?(['raise','lower'].includes(key)?'terrain-elevation':'terrain-surfaces'):'map-tools').append(b);});
  $('tools-expand').onclick=()=>setTerrainPalette($('terrain-palette').hidden);
  $('terrain-close').onclick=()=>setTerrainPalette(false,true);
  $('run-btn').onclick=toggleRun;$('step-btn').onclick=stepSearch;$('back-btn').onclick=backSearch;$('finish-btn').onclick=finishSearch;$('reset-btn').onclick=()=>{training=false;resetSearch();refreshLayer();};$('history').oninput=seekHistory;
  $('tab-search').onclick=()=>{selectTab(false);syncDrawers();};$('tab-learning').onclick=()=>{selectTab(true);syncDrawers();};$('nav-simulation').onclick=()=>openDrawer('control-panel');$('nav-learning').onclick=()=>{const same=learning;selectTab(true);if(!same&&$('control-panel').classList.contains('open')){mobilePanel='control-panel';syncDrawers();}else openDrawer('control-panel');};
  $('algorithm').onchange=()=>{updateAlgorithm();resetSearch('Algorithm changed. A new perspective on the same city.');};['heuristic','weight','diagonal'].forEach(id=>$(id).addEventListener('change',()=>changeSearchSettings(id)));
  [['weight',1],['alpha',2],['gamma',2],['decay',3]].forEach(([id,digits])=>$(id).addEventListener('input',()=>{setText(id+'-value',Number($(id).value).toFixed(digits));if(learner&&id!=='weight')learner.options[id]=Number($(id).value);}));$('speed').oninput=updateSpeed;
  ['episodes','max-steps','batch-size','epsilon'].forEach(id=>$(id).addEventListener('change',()=>{validateLearning();syncQuickControls();if(learner&&id==='max-steps')learner.options.maxSteps=Number($('max-steps').value);}));['heatmap','policy-arrows'].forEach(id=>$(id).onchange=refreshLayer);$('policy-btn').onclick=testPolicy;$('reset-agent').onclick=()=>{training=false;learner=null;policyResult=null;city?.setPath(null);setRunButton();setState('Ready');refreshLayer();drawPulse();['rl-episodes','rl-success'].forEach(id=>setText(id,'0'));setText('rl-reward','—');setText('rl-epsilon',$('epsilon').value);setText('training-percent','0%');$('training-progress').value=0;renderStats();drawMinimap();message('A fresh start for your agent.');log('Agent memory reset.');};
  document.querySelectorAll('[data-preset]').forEach(b=>b.onclick=()=>generate(b.dataset.preset));$('regenerate').onclick=()=>generate(preset,true);$('grid-size').onchange=()=>generate(preset);$('seed').onchange=()=>generate(preset);$('more-maps').onclick=showMaps;$('edit-start').onclick=()=>selectTool('start');$('edit-goal').onclick=()=>selectTool('goal');
  document.querySelectorAll('[data-camera]').forEach(b=>b.onclick=()=>setCamera(b.dataset.camera));document.querySelectorAll('[data-light]').forEach(b=>b.onclick=()=>setLighting(b.dataset.light));$('orbit-btn').onclick=()=>setOrbit(!orbit);$('reset-camera').onclick=()=>city?.fitCity();$('minimap-button').onclick=()=>setCamera('top');$('zoom-in').onclick=()=>city?.zoom(1.25);$('zoom-out').onclick=()=>city?.zoom(.8);
  $('compass').onclick=()=>{if(!city)return;setOrbit(false);city.resetNorth();updateCompass();};
  $('nav-compare').onclick=compare;$('export-btn').onclick=showExport;$('save-btn').onclick=saveCity;$('load-btn').onclick=loadMenu;$('more-maps').onclick=showMaps;$('help-btn').onclick=$('shortcuts-footer').onclick=showHelp;$('nav-layers').onclick=showLayers;$('nav-settings').onclick=showSettings;
  $('about-btn').onclick=()=>showModal('Cities are complex. Stay curious.',`<p>MetroMind AI brings classical pathfinding and reinforcement learning into a living, editable 3D city. Build an environment, experiment with nine algorithms, and watch every decision become visible.</p><p>Architecture, traffic, and lighting are generated locally. Vehicles are visual atmosphere; routing uses the actual terrain, elevation, and movement rules you set. This is a research and learning sandbox.</p><div class="comparison-summary"><span>9 search algorithms</span><span>Q-learning agent</span><span>100% local</span></div>`);
  $('close-modal').onclick=closeModal;$('modal').addEventListener('click',e=>{if(e.target===$('modal')){const r=$('modal').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal();}});$('modal').addEventListener('cancel',()=>{comparisonToken++;lastFocus?.focus();});
  $('modal-content').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.map){generate(b.dataset.map);closeModal();return;}if(b.dataset.layer){layer=b.dataset.layer;refreshLayer();closeModal();toast(({base:'Architecture',search:'Search activity',cost:'Terrain costs'})[layer]+' layer selected.');return;}switch(b.dataset.action){case'export-json':exportJSON();break;case'export-csv':exportCSV();break;case'export-log':exportLog();break;case'import-file':$('import-file').click();break;case'load-local':try{importCity(localStorage.getItem('metromind-city-studio'));}catch{toast('Browser storage is unavailable.','warn');}break;case'new-city':generate('downtown',true);closeModal();break;}});
  $('import-file').onchange=async e=>{const file=e.target.files[0];if(file){if(file.size>5000000){toast('Choose a city layout smaller than 5 MB.','warn');return;}importCity(await file.text());e.target.value='';}};
  $('activity-tab').onclick=()=>{$('activity-content').hidden=false;$('insights-content').hidden=true;$('activity-tab').classList.add('active');$('insights-tab').classList.remove('active');};$('insights-tab').onclick=()=>{$('activity-content').hidden=true;$('insights-content').hidden=false;$('activity-tab').classList.remove('active');$('insights-tab').classList.add('active');};$('clear-log').onclick=()=>{journal=[];$('activity-log').replaceChildren();setText('log-count',0);};$('download-log').onclick=exportLog;
  $('toggle-analytics').onclick=()=>openDrawer('analytics-panel');$('close-controls').onclick=()=>closePanel('control-panel');$('close-analytics').onclick=()=>closePanel('analytics-panel');$('drawer-backdrop').onclick=()=>closeDrawers();$('fullscreen-btn').onclick=$('restore-map-ui').onclick=immersive;
  $('pin-controls').onclick=()=>togglePanelPin('control-panel');$('pin-insights').onclick=()=>togglePanelPin('analytics-panel');
  $('quick-maps').onclick=showMaps;$('quick-regenerate').onclick=()=>generate(preset,true);
  $('quick-diagonal').onchange=()=>{$('diagonal').checked=$('quick-diagonal').checked;changeSearchSettings('diagonal');};
  $('live-replan').onchange=syncQuickControls;$('quick-replan').onchange=()=>{$('live-replan').checked=$('quick-replan').checked;syncQuickControls();};
  $('quick-episodes').onchange=()=>{$('episodes').value=$('quick-episodes').value;validateLearning();syncQuickControls();};$('quick-policy').onclick=testPolicy;
  $('workspace-menu').onclick=showWorkspaceMenu;
  $('sidebar-toggle').onclick=toggleSidebar;
  $('free-build-btn').onclick=startFreeBuild;$('builder-done').onclick=stopFreeBuild;$('build-blank').onclick=newFreeCanvas;$('build-undo').onclick=undoBuild;$('build-redo').onclick=redoBuild;
  document.querySelectorAll('[data-build-tool]').forEach(button=>button.onclick=()=>{finishBuildStroke();selectTool(button.dataset.buildTool==='road'?$('build-surface').value:button.dataset.buildTool);});
  $('brush-size').onchange=()=>{finishBuildStroke();brushSize=[1,3,5].includes(Number($('brush-size').value))?Number($('brush-size').value):1;updateBuilder();};
  $('build-surface').onchange=()=>{const surface=$('build-surface').value;finishBuildStroke();selectTool(surface);};$('grid-guides').onchange=()=>city?.setGridGuides($('grid-guides').checked);
  document.addEventListener('keydown',event=>{if(!editing||!(event.ctrlKey||event.metaKey)||event.target.closest('input,select,textarea,[contenteditable="true"]'))return;const key=event.key.toLowerCase();if(key==='z'||key==='y'){event.preventDefault();event.stopPropagation();key==='y'||event.shiftKey?redoBuild():undoBuild();}});
  $('modal-content').addEventListener('click',e=>{const action=e.target.closest('button')?.dataset.workspace;if(!action)return;closeModal();if(action==='freebuild'){startFreeBuild();}else if(action==='simulation'||action==='learning'){selectTab(action==='learning');openDrawer('control-panel');}else if(action==='layers')showLayers();else if(action==='display')showSettings();else if(action==='focus')immersive();else if(action==='help')showHelp();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('modal').open){if(!$('terrain-palette').hidden)setTerrainPalette(false,true);else if(document.body.classList.contains('immersive'))immersive();else closeDrawers();return;}if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,select,textarea,[contenteditable="true"]'))return;if($('modal').open)return;const key=e.key.toLowerCase();if(key===' '){e.preventDefault();toggleRun();}else if(key==='s'||key==='f'){e.preventDefault();stepSearch();}else if(key==='b')backSearch();else if(key==='r'){training=false;resetSearch();}else if(key==='x')compare();else if(key==='t'){selectTab(true);if(!$('control-panel').classList.contains('open'))openDrawer('control-panel');else syncDrawers();}else if(key==='e')startFreeBuild();else if(key==='p'&&editing)selectTool('road');else if(key==='g')immersive();else if(key==='?')showHelp();else if(key==='v')selectTool('view');else if(key==='c'){showMaps();}else if(/^[1-9]$/.test(key))selectTool(tools[Number(key)][0]);});
  function initScene(){
    try{
      city=new MetroCity($('city-canvas'),{onCell:paint,onHover:hover,onPaintWorld:paintWorld,onHoverWorld:hoverWorld,onStrokeEnd:finishBuildStroke});
      city.reducedMotion=settings.reducedMotion;
      city.setEditor(editing,{brushSize,showGrid:$('grid-guides').checked});city.setGrid(grid);city.setTool(tool);city.setLayer(layer);city.setMode(light);city.setQuality(settings.quality);
      city.setTraffic(settings.traffic);city.setLandscape(settings.landscape);city.setParticles(settings.particles);
      city.setSearch(learning?new Set():search?.visited||new Set(),learning?new Set():search?.frontier||new Set(),learning?policyResult?.path||null:search?.path||null);
      refreshLayer();resize();compassAngle=null;compassLabel='';updateCompass();$('scene-loading').hidden=true;$('scene-error').hidden=true;
    }catch(error){$('scene-loading').hidden=true;$('scene-error').hidden=false;setText('scene-error-text',error.message?.includes('WebGL')?'Enable hardware acceleration in your browser, then try again.':error.message||'The 3D engine could not start.');log('3D rendering unavailable: '+error.message,'warn');}
  }
  $('rush-hour-phase').onchange = event => changeRushHourPhase(event.target.value);
  new ResizeObserver(positionRushHourTools).observe($('map-environment'));
  $('retry-scene').onclick=()=>{city?.destroy();city=null;initScene();};$('city-canvas').addEventListener('webglcontextlost',e=>{e.preventDefault();playing=training=false;setRunButton();$('scene-error').hidden=false;setText('scene-error-text','The graphics context was interrupted. Try again to rebuild the city.');});
  new ResizeObserver(resize).observe($('viewport'));addEventListener('resize',()=>{syncViewportHeight();resize();syncDrawers();});globalThis.visualViewport?.addEventListener('resize',()=>{syncViewportHeight();resize();});document.addEventListener('visibilitychange',()=>{if(document.hidden){playing=training=false;setRunButton();if(search&&!search.done)setState('Paused');}});
  function frame(time){requestAnimationFrame(frame);const dt=Math.min(200,time-lastFrame||16);lastFrame=time;
    updateCompass();
    if(playing&&search){accumulator+=dt*Number($('speed').value)/1000;const count=Math.min(32,Math.floor(accumulator));if(count){accumulator-=count;search.step(count);renderSearch();}}
    if(training&&learner){const remaining=Math.max(0,Number($('episodes').value)-learner.episodes),batch=Math.min(remaining,Number($('batch-size').value),Math.max(1,Math.floor(10000/learner.options.maxSteps)));if(batch)learner.train(batch);if(time-lastUI>180||!remaining)renderLearning();}
    if(time-lastUI>180){lastUI=time;setText('fps',(city?.fps||0)+' FPS');if(training)renderLearning();}
  }
  globalThis.MetroTheme?.init(() => { city?.applyTheme?.(); drawMinimap(); drawPulse(); });
  syncViewportHeight();syncGridInfo();updateAlgorithm();syncDrawers();renderStats();drawMinimap();drawPulse();log('City Studio ready · downtown district · seed 2084.');initScene();globalThis.MetroSelect?.init();requestAnimationFrame(frame);
  if (rushHour.isPhase(requestedPhase)) generate(rushHour.preset, false, requestedPhase);
  globalThis.MetroApp={get grid(){return grid;},get search(){return search;},get learner(){return learner;},get city(){return city;},get state(){return {playing,training,learning,tool,preset,layer,editing,brushSize};},generate,importCity,compare,flushEdits,paintWorld,startFreeBuild,newFreeCanvas,finishBuildStroke};
})();
