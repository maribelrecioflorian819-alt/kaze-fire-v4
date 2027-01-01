const members=[
  {name:'maribel',tag:'MR',color:'#5865f2',status:'En línea',online:true,role:'Propietaria',roleColor:'#f0b232'},
  {name:'ZoroRD',tag:'ZR',color:'#ed4245',status:'Jugando Wanderlands',online:true,role:'Moderadora',roleColor:'#ed4245'},
  {name:'Yuki',tag:'YK',color:'#57f287',status:'En voz · Lobby',online:true,role:'Miembro',roleColor:'#57f287'},
  {name:'Akira',tag:'AK',color:'#eb459e',status:'Transmitiendo',online:true,role:'Miembro',roleColor:'#57f287'},
  {name:'Kairo',tag:'KA',color:'#faa61a',status:'Hace 12 min',online:false,role:'Miembro',roleColor:'#57f287'},
  {name:'Sora',tag:'SO',color:'#3ba55c',status:'Hace 1 h',online:false,role:'Miembro',roleColor:'#57f287'},
  {name:'NightFox',tag:'NF',color:'#a3a6aa',status:'Hace 3 h',online:false,role:'Miembro',roleColor:'#57f287'}
];
const servers={
  wander:{name:'Wanderlands',channels:[
    {category:'INFORMACIÓN',items:[['bienvenido','#','Comienza aquí'],['anuncios','#','Anuncios oficiales'],['reglas','#','Normas del servidor']]},
    {category:'COMUNIDAD',items:[['general','#','Conversación general'],['memes','#','Comparte memes'],['arte','#','Arte y diseños'],['clips','#','Clips de juego']]},
    {category:'VOZ',items:[['Lobby','♪',''],['Música','♪','Bot disponible']]}
  ]},
  gaming:{name:'Gaming Hub',channels:[
    {category:'GAME CHAT',items:[['sala-global','#','Encuentra compañeros'],['torneos','#','Calendario competitivo'],['busco-equipo','#','Recluta tu escuadra']]},
    {category:'VOZ',items:[['Ranked','♪',''],['AFK','♪','']]}
  ]},
  anime:{name:'Anime Core',channels:[
    {category:'FANS',items:[['anime-general','#','Todo sobre anime'],['recomendaciones','#','Nuevas series'],['cosplay','#','Galería cosplay']]},
    {category:'VOZ',items:[['Watch Party','♪','']]}
  ]}
};
const channelNames={bienvenido:'Comienza aquí',general:'Conversación general',anuncios:'Anuncios oficiales',reglas:'Normas del servidor','sala-global':'Encuentra compañeros'};
const dmThreads={
  ZoroRD:[{id:21,user:'ZoroRD',tag:'ZR',color:'#ed4245',time:'Hoy a las 9:12',text:'¡Hola! ¿Listos para la partida de hoy?'}],
  Yuki:[{id:22,user:'Yuki',tag:'YK',color:'#57f287',time:'Hoy a las 9:14',text:'Te mando la lista de juegos para esta noche 🎮'}],
  Akira:[{id:23,user:'Akira',tag:'AK',color:'#eb459e',time:'Ayer',text:'¡Gracias por compartir el clip!'}]
};
const friends=['ZoroRD','Yuki','Akira','Sora'];
const friendRequests=['Kairo'];
const outgoingRequests=[];
const notifications=[
  {id:1,title:'Yuki te mencionó',text:'¿Alguien entra a Ranked hoy?',time:'Hace 4 min',read:false,user:'Yuki'},
  {id:2,title:'Nuevo mensaje de ZoroRD',text:'¡Hola! ¿Listos para jugar?',time:'Hace 18 min',read:false,user:'ZoroRD'},
  {id:3,title:'Wanderlands',text:'Hay 3 eventos nuevos esta semana.',time:'Ayer',read:true,user:'WL'}
];
const accounts=[{name:'maribel',tag:'MR',color:'#5865f2'},{name:'maribel.alt',tag:'MA',color:'#eb459e'}];
let currentServer='wander',currentChannel='bienvenido',currentMessages={},currentView='channel',currentHub='dms',currentDm='';
let selectedFiles=[],joinedVoice=null,onlineStatus='En línea',activeAccount=0,callSeconds=0,callTimer;
let pinnedMessages={},channelPermissions={};

function escapeHtml(v){const d=document.createElement('div');d.textContent=String(v??'');return d.innerHTML}
function toast(text){const x=document.createElement('div');x.className='toast';x.textContent=text;document.querySelector('#toastStack').append(x);setTimeout(()=>x.remove(),3500)}
function openModal(html){document.querySelector('#modalContent').innerHTML=html;document.querySelector('#modal').classList.remove('hidden');document.querySelector('#modalBackdrop').classList.remove('hidden')}
function closeModal(){document.querySelector('#modal').classList.add('hidden');document.querySelector('#modalBackdrop').classList.add('hidden')}
document.querySelector('#modalClose').onclick=closeModal;document.querySelector('#modalBackdrop').onclick=closeModal;

function renderChannels(){
  const pane=document.querySelector('#channels');pane.innerHTML='';
  if(currentView==='hub'||currentView==='dm'){
    document.querySelector('#serverHeader strong').textContent='Mensajes directos';
    const actions=document.createElement('div');actions.className='dmNav';
    actions.innerHTML='<button data-action="hub" data-hub="dms">✉　Mensajes directos</button><button data-action="hub" data-hub="friends">♟　Amigos</button>';
    pane.append(actions);
    const title=document.createElement('div');title.className='category';title.textContent='MENSAJES DIRECTOS';pane.append(title);
    friends.forEach(name=>{const m=members.find(x=>x.name===name);const b=document.createElement('button');b.className='channel dmChannel'+(currentView==='dm'&&currentDm===name?' active':'');b.dataset.dm=name;b.innerHTML=`<span class="dmAvatar">${escapeHtml(m?.tag||name.slice(0,2))}</span><span>${escapeHtml(name)}</span>${m?.online?'<i class="dmOnline"></i>':''}`;pane.append(b)});
    const add=document.createElement('button');add.className='channel';add.dataset.action='new-dm';add.textContent='＋ Añadir mensaje directo';pane.append(add);
    document.querySelector('#voiceSection').innerHTML='';
    return;
  }
  const server=servers[currentServer];document.querySelector('#serverHeader strong').textContent=server.name;
  server.channels.forEach(cat=>{
    const title=document.createElement('div');title.className='category';title.innerHTML=`<span>⌄ ${escapeHtml(cat.category)}</span><button data-action="add-channel" title="Añadir canal">＋</button>`;pane.append(title);
    cat.items.forEach(([name,icon,topic])=>{
      const b=document.createElement('button');b.className='channel'+(name===currentChannel?' active':'');
      b.dataset.channel=name;b.dataset.icon=icon;b.dataset.topic=topic;
      b.innerHTML=`<span class="icon">${escapeHtml(icon)}</span><span>${escapeHtml(name)}</span>${name==='general'?'<span class="unread">3</span>':''}`;
      b.onclick=()=>icon==='♪'?toggleVoice(name):selectChannel(name,icon,topic);
      b.oncontextmenu=e=>{e.preventDefault();openPermissions(name)};
      pane.append(b);
    });
  });
  const voice=joinedVoice?`<div class="voiceStatus"><span>● Conectado a ${escapeHtml(joinedVoice)}</span><button data-action="leave-voice">Desconectar</button></div>`:'';
  document.querySelector('#voiceSection').innerHTML=voice;
}
function selectChannel(name,icon='#',topic=''){
  currentView='channel';currentChannel=name;currentDm='';
  document.querySelectorAll('.server').forEach(x=>x.classList.toggle('active',x.dataset.server===currentServer));
  document.querySelector('.server.home').classList.remove('active');
  document.querySelector('#channelIcon').textContent=icon;
  document.querySelector('#channelTitle').textContent=name;
  document.querySelector('#channelTopic').textContent=topic||channelNames[name]||'';
  document.querySelector('#messageInput').placeholder=`Enviar mensaje a ${icon==='♪'?'':'#'}${name}`;
  renderChannels();renderMessages();
  document.querySelector('#channelPane').classList.remove('open');
}

function seedMessages(){
  currentMessages.bienvenido=[
    {id:1,user:'ZoroRD',tag:'ZR',color:'#ed4245',time:'Hoy a las 9:12',text:'¡Bienvenidos a Wanderlands! Usa @maribel para mencionar a alguien.',reactions:{'👋':4,'🔥':2}},
    {id:2,user:'Yuki',tag:'YK',color:'#57f287',time:'Hoy a las 9:14',text:'¿Alguien entra a Ranked hoy? 🎮',reactions:{'✅':3}},
    {id:3,user:'maribel',tag:'MR',color:'#5865f2',time:'Hoy a las 9:16',text:'Listo. Voy a crear una sala para comenzar.',reactions:{'🚀':2}}
  ];
  currentMessages.general=[
    {id:11,user:'Akira',tag:'AK',color:'#eb459e',time:'Hoy a las 10:02',text:'He subido el nuevo clip a #clips'},
    {id:12,user:'Sora',tag:'SO',color:'#3ba55c',time:'Hoy a las 10:05',text:'¡Qué buena partida!'}
  ];
}
seedMessages();
function activeMessages(){return currentView==='dm'?(dmThreads[currentDm]||(dmThreads[currentDm]=[])):(currentMessages[currentChannel]||[])}
function renderMessages(){
  if(currentView==='hub'){renderHub();return}
  const area=document.querySelector('#messages');
  const channelMessages=activeMessages();
  const label=currentView==='dm'?currentDm:`#${currentChannel}`;
  area.innerHTML=`<div class="welcome"><div class="welcomeMark">${currentView==='dm'?'✉':escapeHtml(document.querySelector('#channelIcon').textContent)}</div><h1>${currentView==='dm'?`Conversación con ${escapeHtml(currentDm)}`:`¡Te damos la bienvenida a #${escapeHtml(currentChannel)}!`}</h1><p>${currentView==='dm'?'Este es el comienzo de tu conversación.':`Este es el inicio del canal ${escapeHtml(currentChannel)}.`}</p></div><div class="dateDivider">HOY</div>`;
  channelMessages.forEach(m=>{
    const el=document.createElement('article');el.className='message';el.dataset.messageId=m.id;
    const body=escapeHtml(m.text||'').replace(/@(maribel|[A-Za-z]+)/g,'<span class="mention">@$1</span>');
    const attachments=(m.attachments||[]).map(a=>a.type?.startsWith('image/')?`<a class="attachment imageAttachment" href="${escapeHtml(a.url)}" target="_blank" rel="noopener"><img src="${escapeHtml(a.url)}" alt="${escapeHtml(a.name)}"><span>${escapeHtml(a.name)}</span></a>`:`<a class="attachment" href="${escapeHtml(a.url)}" download="${escapeHtml(a.name)}">📎 ${escapeHtml(a.name)}</a>`).join('');
    const isPinned=(pinnedMessages[currentChannel]||[]).some(p=>p.id===m.id);
    el.innerHTML=`<button class="avatar" style="background:${escapeHtml(m.color)}">${escapeHtml(m.tag)}</button><div class="messageBody"><div class="messageMeta"><strong style="color:${escapeHtml(m.roleColor||m.color)}">${escapeHtml(m.user)}</strong>${m.edited?'<small class="editedTag">(editado)</small>':''}<time>${escapeHtml(m.time)}</time>${isPinned?'<span class="pinMark" title="Mensaje fijado">📌</span>':''}</div><div class="messageText">${body}</div>${attachments}${m.reactions?`<div class="reactionRow">${Object.entries(m.reactions).map(([e,n])=>`<button class="reaction" data-reaction="${escapeHtml(e)}">${escapeHtml(e)} ${n}</button>`).join('')}</div>`:''}</div><div class="messageActions"><button data-action="react" title="Añadir reacción">☺</button><button data-action="thread" title="Crear hilo">≡</button><button data-action="reply" title="Responder">↩</button><button data-action="message-menu" title="Más">•••</button></div>`;
    el.querySelectorAll('.reaction').forEach(r=>r.onclick=()=>{r.classList.toggle('mine');r.textContent=r.textContent.replace(/\d+$/,x=>r.classList.contains('mine')?Number(x)+1:Number(x)-1)});
    area.append(el);
  });
  document.querySelector('#chatHeader').classList.remove('hidden');
  document.querySelector('#composerWrap').classList.remove('hidden');
  document.querySelector('#memberPane').classList.toggle('hidden',currentView==='dm');
  document.querySelector('#messageArea').scrollTop=document.querySelector('#messageArea').scrollHeight;
}
function renderHub(){
  document.querySelector('#chatHeader').classList.add('hidden');
  document.querySelector('#composerWrap').classList.add('hidden');
  document.querySelector('#memberPane').classList.add('hidden');
  const area=document.querySelector('#messages');
  if(currentHub==='friends'){
    area.innerHTML=`<section class="hubView"><h1>Amigos</h1><nav class="hubTabs"><button class="selected">Todos · ${friends.length}</button><button data-action="friend-requests">Pendientes · ${friendRequests.length}</button><button data-action="add-friend">Añadir amigo</button></nav><h3>TUS AMIGOS — ${friends.length}</h3><div class="hubList">${friends.map(n=>renderFriendCard(n)).join('')}</div></section>`;
  }else if(currentHub==='requests'){
    area.innerHTML=`<section class="hubView"><h1>Solicitudes de amistad</h1><h3>RECIBIDAS — ${friendRequests.length}</h3><div class="hubList">${friendRequests.length?friendRequests.map(n=>`<div class="hubCard"><span>${escapeHtml(n)}</span><div><button class="primaryBtn" data-action="accept-friend" data-user="${escapeHtml(n)}">Aceptar</button><button data-action="decline-friend" data-user="${escapeHtml(n)}">Ignorar</button></div></div>`).join(''):'<p>No tienes solicitudes recibidas.</p>'}</div><h3>ENVIADAS — ${outgoingRequests.length}</h3><div class="hubList">${outgoingRequests.length?outgoingRequests.map(n=>`<div class="hubCard"><span>${escapeHtml(n)}</span><small>Solicitud pendiente</small></div>`).join(''):'<p>No tienes solicitudes enviadas.</p>'}</div></section>`;
  }else{
    area.innerHTML=`<section class="hubView"><h1>Mensajes directos</h1><p>Conversa con tus amigos o empieza algo nuevo.</p><button class="primaryBtn" data-action="new-dm">＋ Nuevo mensaje</button><div class="hubList">${friends.map(n=>renderFriendCard(n,true)).join('')}</div></section>`;
  }
  document.querySelector('#messageArea').scrollTop=0;
}
function renderFriendCard(name,dmOnly=false){
  const m=members.find(x=>x.name===name)||{name,tag:name.slice(0,2),color:'#5865f2',status:'En línea',online:true,roleColor:'#57f287'};
  return `<div class="hubCard"><button class="avatar" style="background:${escapeHtml(m.color)}">${escapeHtml(m.tag)}</button><div class="hubUser"><strong style="color:${escapeHtml(m.roleColor)}">${escapeHtml(name)}</strong><small>${m.online?'● En línea':'Desconectado'} · ${escapeHtml(m.status)}</small></div><div><button data-action="open-dm" data-user="${escapeHtml(name)}">Mensaje</button>${dmOnly?'':`<button data-action="remove-friend" data-user="${escapeHtml(name)}">•••</button>`}</div></div>`;
}
function openDm(name){
  currentView='dm';currentDm=name;currentServer=null;
  document.querySelectorAll('.server').forEach(x=>x.classList.remove('active'));
  document.querySelector('.server.home').classList.add('active');
  const member=members.find(x=>x.name===name)||{tag:name.slice(0,2),color:'#5865f2'};
  document.querySelector('#channelIcon').textContent='✉';document.querySelector('#channelTitle').textContent=name;document.querySelector('#channelTopic').textContent='Mensaje directo';
  document.querySelector('#messageInput').placeholder=`Enviar mensaje a @${name}`;
  renderChannels();renderMessages();document.querySelector('#channelPane').classList.remove('open');
}
function showHub(view='dms'){
  currentView='hub';currentHub=view;currentServer=null;
  document.querySelectorAll('.server').forEach(x=>x.classList.remove('active'));
  document.querySelector('.server.home').classList.add('active');
  renderChannels();renderMessages();document.querySelector('#channelPane').classList.remove('open');
}
function renderMembers(){
  const online=document.querySelector('#onlineMembers'),offline=document.querySelector('#offlineMembers');online.innerHTML='';offline.innerHTML='';
  members.forEach(m=>{
    const el=document.createElement('div');el.className='member'+(m.online?'':' offline');
    el.innerHTML=`<button class="avatar" style="background:${escapeHtml(m.color)}">${escapeHtml(m.tag)}${m.online?'<span></span>':''}</button><div class="memberInfo"><strong style="color:${escapeHtml(m.roleColor)}">${escapeHtml(m.name)}</strong><small>${escapeHtml(m.status)}</small></div>`;
    el.onclick=()=>openModal(`<h2>${escapeHtml(m.name)}</h2><p class="roleLabel" style="color:${escapeHtml(m.roleColor)}">${escapeHtml(m.role)}</p><p><strong>Estado:</strong> ${escapeHtml(m.status)}</p><div class="modalGrid"><button class="modalCard" data-action="open-dm" data-user="${escapeHtml(m.name)}">Enviar mensaje</button><button class="modalCard" data-action="call-member" data-user="${escapeHtml(m.name)}">Llamar</button><button class="modalCard" data-action="add-friend" data-user="${escapeHtml(m.name)}">Añadir amigo</button></div>`);
    (m.online?online:offline).append(el);
  });
  document.querySelector('#onlineCount').textContent=members.filter(m=>m.online).length;
}
function addReaction(m){
  openModal(`<h2>Añadir reacción</h2><div class="modalGrid"><button class="modalCard" data-action="choose-reaction" data-emoji="👍">👍 Pulgar arriba</button><button class="modalCard" data-action="choose-reaction" data-emoji="❤️">❤️ Corazón</button><button class="modalCard" data-action="choose-reaction" data-emoji="😂">😂 Risa</button><button class="modalCard" data-action="choose-reaction" data-emoji="🎉">🎉 Fiesta</button></div>`);
  document.querySelectorAll('[data-action="choose-reaction"]').forEach(b=>b.onclick=()=>{m.reactions||(m.reactions={});m.reactions[b.dataset.emoji]=(m.reactions[b.dataset.emoji]||0)+1;closeModal();renderMessages()});
}
function openThread(m){
  openModal(`<h2>Hilo: ${escapeHtml(m.text)}</h2><p>2 participantes · Sin respuestas nuevas</p><div class="settingsRow"><strong>Yuki</strong><span>¡Yo voy! 🎮</span></div><div class="settingsRow"><strong>Sora</strong><span>Los acompaño.</span></div><textarea id="threadReply" class="modalInput" placeholder="Responder al hilo"></textarea><button class="primaryBtn" data-action="thread-send">Enviar respuesta</button>`);
}
function openMessageMenu(m){
  const mine=m.user==='maribel';
  openModal(`<h2>Acciones del mensaje</h2><div class="modalGrid"><button class="modalCard" data-action="pin-message" data-id="${m.id}">${(pinnedMessages[currentChannel]||[]).some(p=>p.id===m.id)?'Quitar fijado':'Fijar mensaje'}</button><button class="modalCard" data-action="copy-message" data-id="${m.id}">Copiar texto</button>${mine?`<button class="modalCard" data-action="edit-message" data-id="${m.id}">Editar mensaje</button><button class="modalCard dangerCard" data-action="delete-message" data-id="${m.id}">Eliminar mensaje</button>`:''}<button class="modalCard" data-action="thread" data-id="${m.id}">Crear hilo</button></div>`);
}
function openPermissions(channel=currentChannel){
  const key=`${currentServer}:${channel}`,perms=channelPermissions[key]||{everyone:true,members:true,send:true,attach:true,voice:true};
  openModal(`<h2>Permisos del canal</h2><p>${escapeHtml(channel)} · Define quién puede ver y participar.</p><label class="settingsRow"><strong>Rol a configurar</strong><select id="permissionRole"><option>@everyone</option><option>Miembro</option><option>Moderadora</option></select></label>${[['view','Ver canal'],['send','Enviar mensajes'],['attach','Adjuntar archivos'],['voice','Conectarse a voz']].map(([id,label])=>`<div class="settingsRow"><strong>${label}</strong><button class="toggle ${perms[id]===false?'':'on'}" data-permission="${id}"><i></i></button></div>`).join('')}<button class="primaryBtn" data-action="save-permissions" data-channel="${escapeHtml(channel)}">Guardar cambios</button>`);
  document.querySelectorAll('[data-permission]').forEach(b=>b.onclick=()=>b.classList.toggle('on'));
}
function openInvite(){
  const invite=`https://wandel.chat/invite/${Math.random().toString(36).slice(2,9)}`;
  openModal(`<h2>Invitar amigos a ${escapeHtml(servers[currentServer]?.name||'Wandel Chat')}</h2><p>Comparte este enlace para invitar a alguien al servidor.</p><div class="inviteRow"><input id="inviteLink" readonly value="${invite}"><button class="primaryBtn" data-action="copy-invite">Copiar</button></div><label class="settingsRow"><span>El enlace caduca</span><select><option>En 7 días</option><option>En 24 horas</option><option>Nunca</option></select></label>`);
}
function renderPins(){
  const pins=pinnedMessages[currentChannel]||[];
  openModal(`<h2>Mensajes fijados · #${escapeHtml(currentChannel)}</h2>${pins.length?pins.map(m=>`<div class="pinItem"><strong>${escapeHtml(m.user)}</strong><p>${escapeHtml(m.text)}</p><button data-action="jump-message" data-id="${m.id}">Ver mensaje</button></div>`).join(''):'<p>Aún no hay mensajes fijados. Usa ••• en un mensaje para fijarlo.</p>'}`);
}
function renderNotifications(){
  openModal(`<div class="notificationHead"><h2>Notificaciones</h2><button data-action="mark-read">Marcar todo leído</button></div><div class="notificationList">${notifications.length?notifications.map(n=>`<button class="notificationItem ${n.read?'read':''}" data-action="notification" data-id="${n.id}" data-user="${escapeHtml(n.user)}"><span class="notificationDot"></span><span><strong>${escapeHtml(n.title)}</strong><small>${escapeHtml(n.text)}</small><time>${escapeHtml(n.time)}</time></span></button>`).join(''):'<p>No tienes notificaciones.</p>'}</div>`);
}
function renderAttachments(){
  const box=document.querySelector('#attachmentPreview');box.innerHTML='';
  selectedFiles.forEach((file,index)=>{
    const url=file.url||URL.createObjectURL(file);file.url=url;
    const card=document.createElement('div');card.className='previewCard';
    card.innerHTML=`${file.type.startsWith('image/')?`<img src="${escapeHtml(url)}" alt="">`:'<span>📎</span>'}<small>${escapeHtml(file.name)}</small><button data-action="remove-file" data-index="${index}" title="Quitar archivo">×</button>`;
    box.append(card);
  });
  box.classList.toggle('hidden',selectedFiles.length===0);
}
function sendMessage(){
  const input=document.querySelector('#messageInput'),text=input.value.trim();if(!text&&!selectedFiles.length)return;
  const list=activeMessages(),message={id:Date.now(),user:'maribel',tag:'MR',color:'#5865f2',time:'Ahora',text,reactions:{}};
  if(selectedFiles.length)message.attachments=selectedFiles.map(f=>({name:f.name,type:f.type,url:f.url}));
  list.push(message);input.value='';selectedFiles=[];renderAttachments();renderMessages();
  try{const ws=new WebSocket(`${location.protocol==='https:'?'wss':'ws'}://${location.hostname}:8080`);ws.onopen=()=>ws.send(JSON.stringify({type:'discord_message',server:currentServer,channel:currentChannel,user:'maribel',text}))}catch{}
}
function toggleVoice(channel){
  if(joinedVoice===channel){joinedVoice=null;toast(`Saliste de ${channel}`)}else{joinedVoice=channel;toast(`Conectado a ${channel}`)}
  renderChannels();
}
function openStatusMenu(){
  openModal(`<h2>Estado de actividad</h2><p>Elige cómo apareces ante los demás.</p>${[['En línea','#23a55a'],['Ausente','#f0b232'],['No molestar','#f23f42'],['Invisible','#80848e']].map(([s,c])=>`<button class="statusOption" data-action="set-status" data-status="${s}"><i style="background:${c}"></i>${s}${onlineStatus===s?'<span>✓</span>':''}</button>`).join('')}<hr><h3>Cambiar cuenta</h3>${accounts.map((a,i)=>`<button class="accountOption" data-action="switch-account" data-account="${i}"><span class="avatar" style="background:${a.color}">${a.tag}</span><span><strong>${a.name}</strong><small>${i===activeAccount?'Cuenta actual':'Cambiar a esta cuenta'}</small></span>${i===activeAccount?'✓':''}</button>`).join('')}<button class="modalCard" data-action="add-account">＋ Añadir cuenta</button>`);
}
function openSettings(){
  openModal(`<h2>Ajustes de usuario</h2><div class="settingsRow"><strong>Mostrar actividad</strong><button class="toggle on" data-action="toggle-setting"><i></i></button></div><div class="settingsRow"><strong>Silenciar ruido</strong><button class="toggle" data-action="toggle-setting"><i></i></button></div><div class="settingsRow"><strong>Modo ahorro de datos</strong><button class="toggle" data-action="toggle-setting"><i></i></button></div><div class="settingsRow"><strong>Idioma</strong><span>Español</span></div><div class="settingsRow"><strong>Tema</strong><span>Oscuro</span></div>`);
}
function addFriend(name){
  if(!name){openModal(`<h2>Añadir amigo</h2><p>Introduce el nombre de usuario de tu amigo.</p><div class="inviteRow"><input id="friendName" placeholder="Usuario"><button class="primaryBtn" data-action="submit-friend">Enviar solicitud</button></div>`);return}
  if(friends.includes(name)){toast(`${name} ya es tu amigo`);return}
  if(!outgoingRequests.includes(name))outgoingRequests.push(name);
  toast(`Solicitud de amistad enviada a ${name}`);
}

document.querySelector('#profileAvatar').onclick=openStatusMenu;
document.querySelector('#serverMenu').onclick=()=>openModal(`<h2>${escapeHtml(servers[currentServer]?.name||'Servidor')}</h2><div class="modalGrid"><button class="modalCard" data-action="invite">✉ Invitar personas</button><button class="modalCard" data-action="permissions">⚙ Permisos de canal</button><button class="modalCard" data-action="hub" data-hub="friends">♟ Ver amigos</button><button class="modalCard" data-action="explore">⌖ Descubrir servidores</button></div>`);
document.querySelector('#channels').addEventListener('click',e=>{const dm=e.target.closest('[data-dm]');if(dm)openDm(dm.dataset.dm)});
document.querySelectorAll('.server[data-server]').forEach(b=>b.onclick=()=>{
  currentServer=b.dataset.server;currentView='channel';currentChannel=servers[currentServer].channels.flatMap(c=>c.items).find(item=>item[1]!=='♪')[0];
  selectChannel(currentChannel,'#',channelNames[currentChannel]||'');
});
document.querySelector('.server.home').onclick=()=>showHub('dms');
document.querySelector('#memberToggle').onclick=()=>{const p=document.querySelector('#memberPane');p.classList.toggle('hidden')};
document.querySelector('#mobileMenu').onclick=()=>document.querySelector('#channelPane').classList.toggle('open');
document.querySelector('#searchInput').oninput=e=>{
  const q=e.target.value.toLowerCase().trim();if(!q)return;
  const matches=activeMessages().filter(m=>(m.text||'').toLowerCase().includes(q));
  toast(`${matches.length} resultado${matches.length===1?'':'s'} de búsqueda`);
};
document.querySelector('#composer').onsubmit=e=>{e.preventDefault();sendMessage()};
document.querySelector('#messageInput').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendMessage()}};
document.querySelector('#emojiBtn').onclick=()=>openModal(`<h2>Seleccionar emoji</h2><div class="modalGrid">${['😀','😎','🔥','❤️','🎮','👋'].map(e=>`<button class="modalCard" data-action="choose-emoji" data-emoji="${e}">${e}</button>`).join('')}</div>`);
document.querySelector('#gifBtn').onclick=()=>toast('Explorador GIF abierto');
document.querySelector('#giftBtn').onclick=()=>openModal('<h2>Enviar regalo</h2><p>Regala Nitro, Stickers o efectos de perfil.</p><div class="modalGrid"><button class="modalCard">Nitro mensual</button><button class="modalCard">Paquete de stickers</button></div>');
document.querySelector('#addAttachment').onclick=()=>document.querySelector('#attachmentInput').click();
document.querySelector('#attachmentInput').onchange=e=>{selectedFiles.push(...Array.from(e.target.files));e.target.value='';renderAttachments()};
document.querySelector('#pinToggle').onclick=renderPins;
document.querySelector('#threadToggle').onclick=()=>openModal('<h2>Hilos activos</h2><p>Aún no hay hilos activos en este canal.</p>');
document.querySelector('#bellToggle').onclick=renderNotifications;
document.querySelector('#settingsBtn').onclick=openSettings;
document.querySelector('#muteBtn').onclick=e=>{e.currentTarget.classList.toggle('on');toast(e.currentTarget.classList.contains('on')?'Micrófono silenciado':'Micrófono activado')};
document.querySelector('#deafenBtn').onclick=e=>{e.currentTarget.classList.toggle('on');toast(e.currentTarget.classList.contains('on')?'Auriculares silenciados':'Auriculares activados')};
document.querySelector('#addServer').onclick=()=>openModal('<h2>Añadir servidor</h2><div class="modalGrid"><button class="modalCard" data-action="create-server">Crear mi servidor</button><button class="modalCard" data-action="join-server">Unirme con una invitación</button></div>');
document.querySelector('#exploreServer').onclick=()=>openDiscovery();
function openDiscovery(){
  const options=[['🎮','GameZone','gaming'],['🎨','Arte y creatividad','art'],['🎵','Música chill','music'],['📚','Club de estudio','study']];
  openModal(`<h2>Explorar servidores</h2><p>Encuentra una comunidad que te guste.</p><div class="discoveryList">${options.map(([icon,name,id])=>`<div class="discoveryCard"><span>${icon}</span><strong>${name}</strong><small>Comunidad activa · Público</small><button class="primaryBtn" data-action="join-discovery" data-server-id="${id}" data-server-name="${name}">Unirse</button></div>`).join('')}</div>`);
}
function startCall(title='Llamada'){
  document.querySelector('#callTitle').textContent=title;document.querySelector('#callOverlay').classList.remove('hidden');
  document.querySelector('#callGrid').innerHTML='<div class="callTile"><span>MR</span></div><div class="callTile"><span>ZR</span></div>';
  callSeconds=0;clearInterval(callTimer);callTimer=setInterval(()=>{callSeconds++;document.querySelector('#callTimer').textContent=`${String(Math.floor(callSeconds/60)).padStart(2,'0')}:${String(callSeconds%60).padStart(2,'0')}`},1000);
}
document.querySelector('#callHangup').onclick=()=>{clearInterval(callTimer);document.querySelector('#callOverlay').classList.add('hidden')};
document.querySelector('#callMute').onclick=e=>e.currentTarget.classList.toggle('on');
document.querySelector('#callVideo').onclick=()=>toast('Cámara alternada');
document.querySelector('#callScreen').onclick=()=>toast('Compartir pantalla solicitado');
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]');if(!b)return;
  const action=b.dataset.action,id=Number(b.dataset.id),user=b.dataset.user;
  if(action==='hub'){closeModal();showHub(b.dataset.hub)}
  else if(action==='open-dm'){closeModal();openDm(user)}
  else if(action==='new-dm'){openModal(`<h2>Nuevo mensaje</h2><p>Elige un amigo para iniciar una conversación.</p><div class="hubList">${friends.map(n=>`<button class="accountOption" data-action="open-dm" data-user="${escapeHtml(n)}">${escapeHtml(n)}　›</button>`).join('')}</div>`)}
  else if(action==='friend-requests'){showHub('requests')}
  else if(action==='add-friend')addFriend(user||'')
  else if(action==='submit-friend'){const name=document.querySelector('#friendName')?.value.trim();if(name){closeModal();addFriend(name)}else toast('Escribe un nombre de usuario')}
  else if(action==='accept-friend'){if(!friends.includes(user))friends.push(user);friendRequests.splice(friendRequests.indexOf(user),1);closeModal();showHub('requests');toast(`${user} ahora es tu amigo`)}
  else if(action==='decline-friend'){friendRequests.splice(friendRequests.indexOf(user),1);showHub('requests')}
  else if(action==='remove-friend'){friends.splice(friends.indexOf(user),1);showHub('friends');toast(`${user} eliminado de amigos`)}
  else if(action==='react'){const m=activeMessages().find(x=>x.id===Number(b.closest('.message')?.dataset.messageId));if(m)addReaction(m)}
  else if(action==='thread'){const m=activeMessages().find(x=>x.id===id)||activeMessages().find(x=>x.id===Number(b.closest('.message')?.dataset.messageId));if(m)openThread(m)}
  else if(action==='reply'){const m=activeMessages().find(x=>x.id===Number(b.closest('.message')?.dataset.messageId));if(m){document.querySelector('#messageInput').value=`@${m.user} `;document.querySelector('#messageInput').focus()}}
  else if(action==='message-menu'){const m=activeMessages().find(x=>x.id===Number(b.closest('.message')?.dataset.messageId));if(m)openMessageMenu(m)}
  else if(action==='pin-message'){const m=activeMessages().find(x=>x.id===id),pins=pinnedMessages[currentChannel]||(pinnedMessages[currentChannel]=[]);if(m){const i=pins.findIndex(x=>x.id===id);i<0?pins.push(m):pins.splice(i,1);closeModal();renderMessages();toast(i<0?'Mensaje fijado':'Se quitó el mensaje de fijados')}}
  else if(action==='edit-message'){const m=activeMessages().find(x=>x.id===id);if(m)openModal(`<h2>Editar mensaje</h2><textarea id="editMessageText" class="modalInput">${escapeHtml(m.text)}</textarea><button class="primaryBtn" data-action="save-edit" data-id="${m.id}">Guardar</button>`)}
  else if(action==='save-edit'){const m=activeMessages().find(x=>x.id===id),value=document.querySelector('#editMessageText').value.trim();if(m&&value){m.text=value;m.edited=true;closeModal();renderMessages()}}
  else if(action==='delete-message'){const list=activeMessages(),i=list.findIndex(x=>x.id===id);if(i>=0){list.splice(i,1);closeModal();renderMessages();toast('Mensaje eliminado')}}
  else if(action==='copy-message'){const m=activeMessages().find(x=>x.id===id);if(m){navigator.clipboard?.writeText(m.text);toast('Texto copiado')}}
  else if(action==='choose-emoji'){document.querySelector('#messageInput').value+=b.dataset.emoji;closeModal();document.querySelector('#messageInput').focus()}
  else if(action==='copy-invite'){const input=document.querySelector('#inviteLink');input.select();navigator.clipboard?.writeText(input.value);toast('Enlace de invitación copiado')}
  else if(action==='invite'){closeModal();openInvite()}
  else if(action==='permissions'){closeModal();openPermissions()}
  else if(action==='save-permissions'){const key=`${currentServer}:${b.dataset.channel}`,perms={};document.querySelectorAll('[data-permission]').forEach(t=>perms[t.dataset.permission]=t.classList.contains('on'));channelPermissions[key]=perms;closeModal();toast('Permisos guardados')}
  else if(action==='add-channel'){openModal(`<h2>Crear canal</h2><div class="inviteRow"><input id="newChannelName" placeholder="nombre-del-canal"><button class="primaryBtn" data-action="create-channel">Crear</button></div><p>Haz clic derecho en un canal para configurar permisos.</p>`)}
  else if(action==='create-channel'){const name=document.querySelector('#newChannelName').value.trim().toLowerCase().replace(/\s+/g,'-');if(name){servers[currentServer].channels[0].items.push([name,'#','Canal nuevo']);closeModal();renderChannels();selectChannel(name,'#','Canal nuevo')}}
  else if(action==='leave-voice'){joinedVoice=null;renderChannels();toast('Te desconectaste del canal de voz')}
  else if(action==='set-status'){onlineStatus=b.dataset.status;document.querySelector('#profileAvatar').classList.toggle('offlineStatus',onlineStatus==='Invisible');const status=document.querySelector('#accountBar small');status.textContent=onlineStatus;members[0].status=onlineStatus;members[0].online=onlineStatus!=='Invisible';renderMembers();closeModal()}
  else if(action==='switch-account'){activeAccount=Number(b.dataset.account);const account=accounts[activeAccount],avatar=document.querySelector('#profileAvatar');avatar.textContent=account.tag;const dot=document.createElement('span');avatar.append(dot);document.querySelector('#accountBar strong').textContent=account.name;avatar.style.background=account.color;closeModal();toast(`Cambiaste a ${account.name}`)}
  else if(action==='add-account'){accounts.push({name:'maribel.alt'+(accounts.length),tag:'MA',color:'#eb459e'});closeModal();openStatusMenu()}
  else if(action==='toggle-setting')b.classList.toggle('on')
  else if(action==='mark-read'){notifications.forEach(n=>n.read=true);renderNotifications()}
  else if(action==='notification'){const n=notifications.find(x=>x.id===Number(b.dataset.id));if(n)n.read=true;closeModal();if(friends.includes(user))openDm(user)}
  else if(action==='remove-file'){const file=selectedFiles.splice(Number(b.dataset.index),1)[0];if(file?.url)URL.revokeObjectURL(file.url);renderAttachments()}
  else if(action==='thread-send'){const text=document.querySelector('#threadReply').value.trim();if(text){closeModal();toast('Respuesta enviada al hilo')}}
  else if(action==='call-member'){closeModal();startCall(`Llamada con ${user}`)}
  else if(action==='explore'){closeModal();openDiscovery()}
  else if(action==='create-server'){closeModal();toast('Asistente de creación de servidor abierto')}
  else if(action==='join-server'){openModal('<h2>Unirse a un servidor</h2><div class="inviteRow"><input id="inviteCode" placeholder="https://wandel.chat/invite/..."><button class="primaryBtn" data-action="submit-invite">Unirse</button></div>')}
  else if(action==='submit-invite'){closeModal();toast('Buscando invitación…')}
  else if(action==='join-discovery'){const name=b.dataset.serverName,id=b.dataset.serverId;if(!servers[id])servers[id]={name,channels:[{category:'GENERAL',items:[['general','#','Canal general'],['presentaciones','#','Preséntate']]},{category:'VOZ',items:[['Lobby','♪','']]}]};const rail=document.querySelector('#serverRail');if(!rail.querySelector(`[data-server="${id}"]`)){const serverButton=document.createElement('button');serverButton.className='server';serverButton.dataset.server=id;serverButton.title=name;serverButton.textContent=name.split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase();serverButton.onclick=()=>{currentServer=id;selectChannel('general','#','Canal general')};rail.insertBefore(serverButton,document.querySelector('#addServer'))}closeModal();toast(`Te uniste a ${name}`)}
  else if(action==='jump-message'){const id=String(b.dataset.id);closeModal();const el=document.querySelector(`.message[data-message-id="${id}"]`);el?.scrollIntoView({behavior:'smooth',block:'center'})}
});
renderChannels();renderMembers();renderMessages();renderAttachments();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
