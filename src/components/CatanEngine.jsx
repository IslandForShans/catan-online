import { useState, useEffect, useRef } from "react";

// ═══════════════════════════════════════════════════════════
//  CONSTANTS  (CN3081 rulebook)
// ═══════════════════════════════════════════════════════════
const TERRAIN = {
  FOREST:    { id:"FOREST",    color:"#3a7d2c", label:"Forest",    resource:"WOOD"  },
  HILLS:     { id:"HILLS",     color:"#c1622b", label:"Hills",     resource:"BRICK" },
  PASTURE:   { id:"PASTURE",   color:"#88c057", label:"Pasture",   resource:"WOOL"  },
  FIELDS:    { id:"FIELDS",    color:"#ddb830", label:"Fields",    resource:"WHEAT" },
  MOUNTAINS: { id:"MOUNTAINS", color:"#8b8b8b", label:"Mountains", resource:"ORE"   },
  DESERT:    { id:"DESERT",    color:"#c9a96e", label:"Desert",    resource:null    },
};

const RESOURCES = ["WOOD","BRICK","WOOL","WHEAT","ORE"];
const RES_COLOR = { WOOD:"#3a7d2c", BRICK:"#c1622b", WOOL:"#88c057", WHEAT:"#ddb830", ORE:"#8b8b8b" };
const RES_EMOJI = { WOOD:"🪵", BRICK:"🧱", WOOL:"🐑", WHEAT:"🌾", ORE:"⛰️" };

const BUILDING_COSTS = {
  ROAD:       { BRICK:1, WOOD:1 },
  SETTLEMENT: { BRICK:1, WOOD:1, WOOL:1, WHEAT:1 },
  CITY:       { WHEAT:2, ORE:3 },
  DEV_CARD:   { WOOL:1, WHEAT:1, ORE:1 },
};

const VP_WIN = 10;
const PLAYER_COLORS = ["#e63946","#2196F3","#FF9800","#9C27B0"];
const PLAYER_NAMES  = ["Red","Blue","Orange","Purple"];

// ═══════════════════════════════════════════════════════════
//  BOARD GEOMETRY
//
//  Pointy-top hexes, axial coords (q,r).
//  Layout rows (top→bottom): 3–4–5–4–3  = 19 land hexes
//
//  Row r=-2: q = -1, 0, 1          (3 hexes)
//  Row r=-1: q = -2,-1, 0, 1       (4 hexes)
//  Row r= 0: q = -2,-1, 0, 1, 2   (5 hexes)
//  Row r= 1: q = -1, 0, 1, 2      (4 hexes)
//  Row r= 2: q =  0, 1, 2         (3 hexes)
//
//  Pixel conversion (pointy-top):
//    x = size * √3 * (q + r/2)
//    y = size * 3/2 * r
// ═══════════════════════════════════════════════════════════

const HEX_COORDS = [
  // r=-2
  {q:-1,r:-2},{q:0,r:-2},{q:1,r:-2},
  // r=-1
  {q:-2,r:-1},{q:-1,r:-1},{q:0,r:-1},{q:1,r:-1},
  // r=0
  {q:-2,r:0},{q:-1,r:0},{q:0,r:0},{q:1,r:0},{q:2,r:0},
  // r=1
  {q:-1,r:1},{q:0,r:1},{q:1,r:1},{q:2,r:1},
  // r=2
  {q:0,r:2},{q:1,r:2},{q:2,r:2},
];

// CN3081 fixed setup terrain — reading order matches HEX_COORDS
const FIXED_TERRAIN = [
  "MOUNTAINS","PASTURE","FOREST",
  "FIELDS","HILLS","PASTURE","HILLS",
  "FIELDS","FOREST","DESERT","FOREST","MOUNTAINS",
  "FOREST","MOUNTAINS","PASTURE","FIELDS",
  "HILLS","FIELDS","PASTURE",
];

// CN3081 fixed setup number discs — null = desert
const FIXED_NUMBERS = [
  10, 2, 9,
  12, 6, 4, 10,
  9, 11, null, 3, 8,
  8, 3, 4, 5,
  5, 6, 11,
];

// ═══════════════════════════════════════════════════════════
//  PORTS  (CN3081 fixed setup, clockwise from top-right)
//
//  Each port is defined by the land hex it's adjacent to and
//  which edge of that hex faces the ocean (0–5, pointy-top):
//    Corners: 0=top, 1=top-right, 2=bot-right,
//             3=bottom, 4=bot-left, 5=top-left
//    Edge i  = the edge between corner i and corner (i+1)%6
//
//  From the rulebook fixed-setup image (pages 4–5), clockwise:
//   1. Top-right area   → 3:1    on hex( 0,-2) edge 0 (top-right)
//   2. Right-top        → ORE    on hex( 1,-1) edge 1 (right)
//   3. Right-middle     → 3:1    on hex( 2, 0) edge 1 (right)
//   4. Right-bottom     → WHEAT  on hex( 2, 1) edge 2 (bot-right)
//   5. Bottom-right     → WOOD   on hex( 1, 2) edge 3 (bottom)
//   6. Bottom-left      → 3:1    on hex( 0, 2) edge 3 (bottom)
//   7. Left-bottom      → BRICK  on hex(-1, 1) edge 4 (bot-left)
//   8. Left-top         → WOOL   on hex(-2, 0) edge 5 (top-left)
//   9. Top-left         → 3:1    on hex(-1,-2) edge 5 (top-left)
// ═══════════════════════════════════════════════════════════

const PORTS = [
  { hexQ: 0, hexR:-2, edge:0, resource:null    }, // 3:1  top-right
  { hexQ: 1, hexR:-1, edge:1, resource:"ORE"   }, // 2:1  ORE
  { hexQ: 2, hexR: 0, edge:1, resource:null    }, // 3:1  right
  { hexQ: 2, hexR: 1, edge:2, resource:"WHEAT" }, // 2:1  WHEAT
  { hexQ: 1, hexR: 2, edge:3, resource:"WOOD"  }, // 2:1  WOOD
  { hexQ: 0, hexR: 2, edge:3, resource:null    }, // 3:1  bottom
  { hexQ:-1, hexR: 1, edge:4, resource:"BRICK" }, // 2:1  BRICK
  { hexQ:-2, hexR: 0, edge:5, resource:"WOOL"  }, // 2:1  WOOL
  { hexQ:-1, hexR:-2, edge:5, resource:null    }, // 3:1  top-left
];

// ═══════════════════════════════════════════════════════════
//  GEOMETRY HELPERS
// ═══════════════════════════════════════════════════════════
const S3 = Math.sqrt(3);
const HEX_SIZE = 52;
const BOARD_CX = 310;
const BOARD_CY = 300;
const BOARD_W  = 620;
const BOARD_H  = 600;

function hexPx(q, r) {
  return { x: HEX_SIZE * S3 * (q + r/2), y: HEX_SIZE * 1.5 * r };
}

// Pointy-top: corner i angle = i*60° (0°=top, going clockwise)
function hexCorners(cx, cy) {
  return Array.from({length:6}, (_,i) => {
    const a = Math.PI/180 * (60*i);
    return { x: cx + HEX_SIZE * Math.sin(a), y: cy - HEX_SIZE * Math.cos(a) };
  });
}

function ptKey(x, y) { return `${Math.round(x)},${Math.round(y)}`; }

// ═══════════════════════════════════════════════════════════
//  BUILD BOARD
// ═══════════════════════════════════════════════════════════
function buildBoard() {
  const hexes = HEX_COORDS.map((c, i) => ({
    id: i, q:c.q, r:c.r,
    terrain: TERRAIN[FIXED_TERRAIN[i]],
    number:  FIXED_NUMBERS[i],
    hasRobber: FIXED_TERRAIN[i]==="DESERT",
  }));

  const vertexMap = new Map();
  const edgeMap   = new Map();

  hexes.forEach(hex => {
    const {x:hx,y:hy} = hexPx(hex.q, hex.r);
    const cx = BOARD_CX+hx, cy = BOARD_CY+hy;
    const corners = hexCorners(cx, cy);

    corners.forEach((c,i) => {
      const k = ptKey(c.x, c.y);
      if (!vertexMap.has(k))
        vertexMap.set(k, {id:k, x:c.x, y:c.y, hexIds:[], building:null, owner:null});
      vertexMap.get(k).hexIds.push(hex.id);
    });

    corners.forEach((c,i) => {
      const n = corners[(i+1)%6];
      const [a,b] = [ptKey(c.x,c.y), ptKey(n.x,n.y)].sort();
      const ek = `${a}|${b}`;
      if (!edgeMap.has(ek))
        edgeMap.set(ek, {id:ek, x1:c.x,y1:c.y, x2:n.x,y2:n.y,
          vertices:[ptKey(c.x,c.y), ptKey(n.x,n.y)], road:null, owner:null});
    });
  });

  return { hexes, vertices:Object.fromEntries(vertexMap), edges:Object.fromEntries(edgeMap) };
}

const INITIAL = buildBoard();

// Pre-compute which vertices each port covers
function portVertexIds(port) {
  const {x:hx,y:hy} = hexPx(port.hexQ, port.hexR);
  const cx = BOARD_CX+hx, cy = BOARD_CY+hy;
  const corners = hexCorners(cx, cy);
  return [
    ptKey(corners[port.edge].x,       corners[port.edge].y),
    ptKey(corners[(port.edge+1)%6].x, corners[(port.edge+1)%6].y),
  ];
}
const PORT_VTXS = PORTS.map(p => ({ ...p, vids: portVertexIds(p) }));

// ═══════════════════════════════════════════════════════════
//  DEV DECK
// ═══════════════════════════════════════════════════════════
const DECK_TEMPLATE = [
  ...Array(14).fill("KNIGHT"),
  ...Array(5).fill("VICTORY_POINT"),
  ...Array(2).fill("ROAD_BUILDING"),
  ...Array(2).fill("INVENTION"),
  ...Array(2).fill("MONOPOLY"),
];
function shuffle(a) {
  const b=[...a];
  for(let i=b.length-1;i>0;i--){const j=0|Math.random()*(i+1);[b[i],b[j]]=[b[j],b[i]];}
  return b;
}

// ═══════════════════════════════════════════════════════════
//  GAME STATE & LOGIC
// ═══════════════════════════════════════════════════════════
function makePlayer(i) {
  return {
    id:i, name:PLAYER_NAMES[i], color:PLAYER_COLORS[i],
    resources:{WOOD:0,BRICK:0,WOOL:0,WHEAT:0,ORE:0},
    settlements:5, cities:4, roads:15,
    devCards:[], playedKnights:0,
    hasLargestArmy:false, hasLongestRoute:false,
    devPlayedThisTurn:false,
  };
}

function initState(n=3) {
  return {
    phase:"LOBBY", nPlayers:n, turn:0, round:1,
    dice:[null,null], diceRoll:null,
    players:Array.from({length:n},(_,i)=>makePlayer(i)),
    hexes:[...INITIAL.hexes],
    vertices:{...INITIAL.vertices},
    edges:{...INITIAL.edges},
    devDeck:shuffle(DECK_TEMPLATE),
    supply:{WOOD:19,BRICK:19,WOOL:19,WHEAT:19,ORE:19},
    robberHex:INITIAL.hexes.findIndex(h=>h.hasRobber),
    largestArmy:null, longestRoute:null,
    pendingRobber:false, setupIdx:0, actionPhase:"IDLE",
    log:["Welcome to Catan! Choose players and start."],
    winner:null,
  };
}

const canAfford = (p,cost) => Object.entries(cost).every(([r,n])=>(p.resources[r]||0)>=n);
function spend(p,cost){ const r={...p.resources}; Object.entries(cost).forEach(([res,n])=>{r[res]-=n;}); return r; }

function adjVtxs(vid, edges) {
  const out=[];
  Object.values(edges).forEach(e=>{
    if(e.vertices[0]===vid) out.push(e.vertices[1]);
    else if(e.vertices[1]===vid) out.push(e.vertices[0]);
  });
  return out;
}

function distOk(vid, vertices, edges) {
  return adjVtxs(vid, edges).every(nb => !vertices[nb]?.building);
}

function connectedToPlayer(vid, edges, pid) {
  return Object.values(edges).some(e => e.owner===pid && e.vertices.includes(vid));
}

function canSettle(vid, vertices, edges, pid, needRoad) {
  const v=vertices[vid];
  if(!v||v.building) return false;
  if(!distOk(vid,vertices,edges)) return false;
  if(needRoad && !connectedToPlayer(vid,edges,pid)) return false;
  return true;
}

function canRoad(eid, edges, vertices, pid) {
  const e=edges[eid];
  if(!e||e.road) return false;
  const [aid,bid]=e.vertices;
  const a=vertices[aid], b=vertices[bid];
  if(a?.owner===pid||b?.owner===pid) return true;
  return Object.values(edges).some(oe=>{
    if(oe.owner!==pid) return false;
    if(oe.vertices.includes(aid)) return !(a?.owner!==null&&a?.owner!==pid);
    if(oe.vertices.includes(bid)) return !(b?.owner!==null&&b?.owner!==pid);
    return false;
  });
}

function longestRoad(pid, edges, vertices) {
  const mine=Object.values(edges).filter(e=>e.owner===pid);
  if(!mine.length) return 0;
  const adj=new Map();
  mine.forEach(e=>{
    const[a,b]=e.vertices;
    if(!adj.has(a))adj.set(a,[]);if(!adj.has(b))adj.set(b,[]);
    adj.get(a).push({eid:e.id,next:b});adj.get(b).push({eid:e.id,next:a});
  });
  let best=0; const used=new Set();
  function dfs(v,d){
    best=Math.max(best,d);
    (adj.get(v)||[]).forEach(({eid,next})=>{
      if(used.has(eid))return;
      const nv=vertices[next];
      if(nv?.owner!==null&&nv?.owner!==pid)return;
      used.add(eid); dfs(next,d+1); used.delete(eid);
    });
  }
  adj.forEach((_,sv)=>{used.clear();dfs(sv,0);});
  return best;
}

function produce(state, roll) {
  const players=state.players.map(p=>({...p,resources:{...p.resources}}));
  const supply={...state.supply};
  const msgs=[];
  state.hexes.forEach((hex,hi)=>{
    if(hex.number!==roll||hi===state.robberHex) return;
    const res=hex.terrain.resource; if(!res) return;
    const needs={};
    Object.values(state.vertices).forEach(v=>{
      if(v.building&&v.hexIds.includes(hex.id))
        needs[v.owner]=(needs[v.owner]||0)+(v.building==="CITY"?2:1);
    });
    const total=Object.values(needs).reduce((a,b)=>a+b,0); if(!total) return;
    if(supply[res]<total){
      const pids=Object.keys(needs);
      if(pids.length===1){
        const pid=+pids[0],given=Math.min(supply[res],needs[pid]);
        players[pid].resources[res]+=given;supply[res]-=given;
        if(given)msgs.push(`${PLAYER_NAMES[pid]} +${given} ${res} (partial)`);
      } else msgs.push(`No ${res} — supply empty!`);
      return;
    }
    Object.entries(needs).forEach(([pidStr,amt])=>{
      const pid=+pidStr;players[pid].resources[res]+=amt;supply[res]-=amt;
      msgs.push(`${PLAYER_NAMES[pid]} +${amt} ${res}`);
    });
  });
  return {...state,players,supply,log:[...state.log,...msgs]};
}

function calcVP(p, state) {
  let vp=0;
  Object.values(state.vertices).forEach(v=>{if(v.owner===p.id)vp+=v.building==="CITY"?2:1;});
  vp+=p.devCards.filter(c=>c.type==="VICTORY_POINT").length;
  if(p.hasLargestArmy)vp+=2; if(p.hasLongestRoute)vp+=2;
  return vp;
}

function checkWin(s) {
  for(const p of s.players){
    if(calcVP(p,s)>=VP_WIN)
      return {...s,phase:"GAME_OVER",winner:p.id,log:[...s.log,`🏆 ${p.name} wins with ${calcVP(p,s)} VP!`]};
  }
  return s;
}

function updLongest(s) {
  let bestLen=4,bestId=null;
  if(s.longestRoute!==null){bestLen=longestRoad(s.longestRoute,s.edges,s.vertices);bestId=s.longestRoute;}
  s.players.forEach((p,i)=>{const l=longestRoad(i,s.edges,s.vertices);if(l>bestLen){bestLen=l;bestId=i;}});
  const players=s.players.map((p,i)=>({...p,hasLongestRoute:i===bestId&&bestId!==null&&bestLen>=5}));
  return {...s,players,longestRoute:bestId};
}

function updArmy(s) {
  let bestCt=2,bestId=null;
  if(s.largestArmy!==null){bestCt=s.players[s.largestArmy].playedKnights;bestId=s.largestArmy;}
  s.players.forEach((p,i)=>{if(p.playedKnights>bestCt){bestCt=p.playedKnights;bestId=i;}});
  const players=s.players.map((p,i)=>({...p,hasLargestArmy:i===bestId&&bestId!==null}));
  return {...s,players,largestArmy:bestId};
}

function snakeOrder(n){const f=Array.from({length:n},(_,i)=>i);return[...f,...[...f].reverse()];}

function getPortsForPlayer(pid, vertices) {
  const active=[];
  PORT_VTXS.forEach(p=>{
    if(p.vids.some(vid=>vertices[vid]?.owner===pid&&vertices[vid]?.building))
      active.push(p);
  });
  return active;
}

function bestRatio(pid, res, vertices) {
  let ratio=4;
  getPortsForPlayer(pid,vertices).forEach(p=>{
    if(p.resource===null) ratio=Math.min(ratio,3);
    if(p.resource===res)  ratio=Math.min(ratio,2);
  });
  return ratio;
}

function addLog(msg,s){return{...s,log:[...s.log.slice(-80),msg]};}

// ═══════════════════════════════════════════════════════════
//  MAIN COMPONENT
// ═══════════════════════════════════════════════════════════
export default function CatanEngine() {
  const [state,setState]=useState(()=>initState(3));
  const [hovHex,setHovHex]=useState(null);
  const [hovVtx,setHovVtx]=useState(null);
  const [hovEdge,setHovEdge]=useState(null);
  const logRef=useRef(null);

  useEffect(()=>{ if(logRef.current) logRef.current.scrollTop=logRef.current.scrollHeight; },[state.log]);

  const cur=state.players[state.turn];

  // ── Setup helpers ──────────────────────────────────────
  function startGame() {
    setState(s=>{
      const order=snakeOrder(s.nPlayers);
      return addLog("Game started — place your first settlement.",
        {...s,phase:"SETUP_1",setupIdx:0,turn:order[0],actionPhase:"PLACE_SETTLEMENT"});
    });
  }

  function advSetup(s) {
    const order=snakeOrder(s.nPlayers);
    const next=s.setupIdx+1;
    if(next>=order.length)
      return addLog("Setup done! Roll the dice to begin.",
        {...s,phase:"PLAYING",actionPhase:"IDLE",turn:0,round:1,dice:[null,null],diceRoll:null});
    const r2=next>=s.nPlayers;
    return{...s,setupIdx:next,turn:order[next],phase:r2?"SETUP_2":"SETUP_1",actionPhase:"PLACE_SETTLEMENT"};
  }

  // ── Vertex click ───────────────────────────────────────
  function onVertex(vid) {
    setState(prev=>{
      const p=prev.players[prev.turn],v=prev.vertices[vid];
      const setup=(prev.phase==="SETUP_1"||prev.phase==="SETUP_2");

      if(setup&&prev.actionPhase==="PLACE_SETTLEMENT"){
        if(!canSettle(vid,prev.vertices,prev.edges,prev.turn,false))
          return addLog("Invalid — distance rule!",prev);
        const vertices={...prev.vertices,[vid]:{...v,building:"SETTLEMENT",owner:prev.turn}};
        let players=prev.players.map((pl,i)=>i!==prev.turn?pl:{...pl,settlements:pl.settlements-1});
        if(prev.phase==="SETUP_2")
          v.hexIds.forEach(hi=>{
            const res=prev.hexes[hi].terrain.resource;
            if(res) players=players.map((pl,i)=>i!==prev.turn?pl:{...pl,resources:{...pl.resources,[res]:(pl.resources[res]||0)+1}});
          });
        return addLog(`${p.name} placed settlement.`,{...prev,vertices,players,actionPhase:"PLACE_ROAD"});
      }

      if(prev.phase==="PLAYING"&&prev.actionPhase==="IDLE"&&prev.diceRoll!==null&&!prev.pendingRobber){
        if(!v.building){
          if(!canSettle(vid,prev.vertices,prev.edges,prev.turn,true)) return addLog("Invalid placement.",prev);
          if(!canAfford(p,BUILDING_COSTS.SETTLEMENT)) return addLog("Need 🧱🪵🐑🌾 for settlement.",prev);
          const vertices={...prev.vertices,[vid]:{...v,building:"SETTLEMENT",owner:prev.turn}};
          const players=prev.players.map((pl,i)=>i!==prev.turn?pl:{...pl,resources:spend(pl,BUILDING_COSTS.SETTLEMENT),settlements:pl.settlements-1});
          return checkWin(updLongest(addLog(`${p.name} built settlement!`,{...prev,vertices,players})));
        }
        if(v.owner===prev.turn&&v.building==="SETTLEMENT"){
          if(!canAfford(p,BUILDING_COSTS.CITY)) return addLog("Need 🌾🌾⛰️⛰️⛰️ for city.",prev);
          const vertices={...prev.vertices,[vid]:{...v,building:"CITY"}};
          const players=prev.players.map((pl,i)=>i!==prev.turn?pl:{...pl,resources:spend(pl,BUILDING_COSTS.CITY),cities:pl.cities-1,settlements:pl.settlements+1});
          return checkWin(addLog(`${p.name} built city!`,{...prev,vertices,players}));
        }
      }
      return prev;
    });
  }

  // ── Edge click ─────────────────────────────────────────
  function onEdge(eid) {
    setState(prev=>{
      const p=prev.players[prev.turn],e=prev.edges[eid];
      const setup=(prev.phase==="SETUP_1"||prev.phase==="SETUP_2");

      if(setup&&prev.actionPhase==="PLACE_ROAD"){
        if(!canRoad(eid,prev.edges,prev.vertices,prev.turn)) return addLog("Road must connect to settlement.",prev);
        const edges={...prev.edges,[eid]:{...e,road:true,owner:prev.turn}};
        const players=prev.players.map((pl,i)=>i!==prev.turn?pl:{...pl,roads:pl.roads-1});
        return advSetup(addLog(`${p.name} placed road.`,{...prev,edges,players}));
      }

      if(prev.phase==="PLAYING"&&prev.actionPhase==="IDLE"&&prev.diceRoll!==null&&!prev.pendingRobber){
        if(!canAfford(p,BUILDING_COSTS.ROAD)) return addLog("Need 🧱🪵 for road.",prev);
        if(!canRoad(eid,prev.edges,prev.vertices,prev.turn)) return addLog("Invalid road.",prev);
        const edges={...prev.edges,[eid]:{...e,road:true,owner:prev.turn}};
        const players=prev.players.map((pl,i)=>i!==prev.turn?pl:{...pl,resources:spend(pl,BUILDING_COSTS.ROAD),roads:pl.roads-1});
        return checkWin(updLongest(addLog(`${p.name} built road!`,{...prev,edges,players})));
      }
      return prev;
    });
  }

  // ── Hex click (robber) ─────────────────────────────────
  function onHex(hi) {
    setState(prev=>{
      if(!prev.pendingRobber) return prev;
      if(hi===prev.robberHex) return addLog("Choose a different hex.",prev);
      const victims=new Set();
      Object.values(prev.vertices).forEach(v=>{
        if(v.building&&v.owner!==prev.turn&&v.hexIds.includes(hi)) victims.add(v.owner);
      });
      let players=[...prev.players.map(p=>({...p,resources:{...p.resources}}))];
      let msg=`${cur.name} moved the robber.`;
      if(victims.size){
        const vid=[...victims][0|Math.random()*victims.size];
        const hand=Object.entries(players[vid].resources).flatMap(([r,n])=>Array(n).fill(r));
        if(hand.length){
          const stolen=hand[0|Math.random()*hand.length];
          players[vid].resources[stolen]--;players[prev.turn].resources[stolen]++;
          msg=`${cur.name} stole ${stolen} from ${PLAYER_NAMES[vid]}!`;
        }
      }
      return addLog(msg,{...prev,robberHex:hi,pendingRobber:false,players});
    });
  }

  function rollDice() {
    setState(prev=>{
      if(prev.phase!=="PLAYING"||prev.diceRoll!==null) return prev;
      const d1=1+(0|Math.random()*6),d2=1+(0|Math.random()*6),sum=d1+d2;
      if(sum===7){
        let players=prev.players.map(p=>{
          const tot=Object.values(p.resources).reduce((a,b)=>a+b,0);
          if(tot<=7) return p;
          const disc=0|tot/2; let left=disc; const r={...p.resources};
          RESOURCES.forEach(res=>{while(r[res]>0&&left>0){r[res]--;left--;}});
          return{...p,resources:r};
        });
        return addLog(`Rolled ${d1}+${d2}=7 — move the robber!`,{...prev,dice:[d1,d2],diceRoll:7,pendingRobber:true,players});
      }
      return addLog(`Rolled ${d1}+${d2}=${sum}`,produce({...prev,dice:[d1,d2],diceRoll:sum},sum));
    });
  }

  function endTurn() {
    setState(prev=>{
      if(prev.pendingRobber) return addLog("Move the robber first!",prev);
      const next=(prev.turn+1)%prev.nPlayers;
      const round=prev.turn===prev.nPlayers-1?prev.round+1:prev.round;
      const players=prev.players.map((p,i)=>i===prev.turn?{...p,devPlayedThisTurn:false,devCards:p.devCards.map(c=>({...c,newThisTurn:false}))}:p);
      return addLog(`${PLAYER_NAMES[next]}'s turn — round ${round}.`,{...prev,turn:next,round,players,dice:[null,null],diceRoll:null});
    });
  }

  function buyDev() {
    setState(prev=>{
      const p=prev.players[prev.turn];
      if(!canAfford(p,BUILDING_COSTS.DEV_CARD)) return addLog("Need 🐑🌾⛰️.",prev);
      if(!prev.devDeck.length) return addLog("Dev deck empty!",prev);
      const[drawn,...rest]=prev.devDeck;
      const players=prev.players.map((pl,i)=>i!==prev.turn?pl:{...pl,
        resources:spend(pl,BUILDING_COSTS.DEV_CARD),
        devCards:[...pl.devCards,{type:drawn,newThisTurn:true}]});
      return checkWin(addLog(`${p.name} bought dev card!`,{...prev,players,devDeck:rest}));
    });
  }

  function playKnight() {
    setState(prev=>{
      const p=prev.players[prev.turn];
      if(p.devPlayedThisTurn) return addLog("Already played dev card this turn.",prev);
      const ki=p.devCards.findIndex(c=>c.type==="KNIGHT"&&!c.newThisTurn);
      if(ki===-1) return addLog("No knight available.",prev);
      const cards=[...p.devCards]; cards.splice(ki,1);
      const players=prev.players.map((pl,i)=>i!==prev.turn?pl:{...pl,devCards:cards,playedKnights:pl.playedKnights+1,devPlayedThisTurn:true});
      return updArmy(addLog(`${p.name} played Knight — move robber!`,{...prev,players,pendingRobber:true}));
    });
  }

  // ═══════════════════════════════════════════════════════
  //  RENDER HELPERS
  // ═══════════════════════════════════════════════════════
  const setup1=(state.phase==="SETUP_1"||state.phase==="SETUP_2")&&state.actionPhase==="PLACE_SETTLEMENT";
  const setupR=(state.phase==="SETUP_1"||state.phase==="SETUP_2")&&state.actionPhase==="PLACE_ROAD";
  const playing=state.phase==="PLAYING"&&state.diceRoll!==null&&!state.pendingRobber;

  function vtxHint(vid) {
    if(setup1) return canSettle(vid,state.vertices,state.edges,state.turn,false);
    if(playing){
      const v=state.vertices[vid];
      if(!v?.building) return canSettle(vid,state.vertices,state.edges,state.turn,true)&&canAfford(cur,BUILDING_COSTS.SETTLEMENT);
      if(v.building==="SETTLEMENT"&&v.owner===state.turn) return canAfford(cur,BUILDING_COSTS.CITY);
    }
    return false;
  }
  function edgeHint(eid) {
    if(setupR) return canRoad(eid,state.edges,state.vertices,state.turn);
    if(playing) return canRoad(eid,state.edges,state.vertices,state.turn)&&canAfford(cur,BUILDING_COSTS.ROAD);
    return false;
  }

  function statusMsg() {
    if(state.phase==="GAME_OVER") return `🏆 ${state.players[state.winner].name} wins!`;
    if(state.phase==="LOBBY") return "Choose players then Start Game.";
    if(state.pendingRobber) return `${cur.name}: click a hex to move the robber.`;
    if(setup1) return `${cur.name}: place a settlement (click a vertex dot).`;
    if(setupR) return `${cur.name}: place a road (click a dashed edge).`;
    if(state.phase==="PLAYING"&&!state.diceRoll) return `${cur.name}: roll the dice!`;
    if(state.phase==="PLAYING") return `${cur.name}: build, trade, or end turn.`;
    return "";
  }

  // ── SVG rendering ────────────────────────────────────
  const svgHexes = state.hexes.map((hex,hi)=>{
    const{x:hx,y:hy}=hexPx(hex.q,hex.r);
    const cx=BOARD_CX+hx,cy=BOARD_CY+hy;
    const corners=hexCorners(cx,cy);
    const pts=corners.map(c=>`${c.x},${c.y}`).join(" ");
    const rob=hi===state.robberHex;
    const canRob=state.pendingRobber&&hi!==state.robberHex;
    const hov=hovHex===hi;
    const isRed=hex.number===6||hex.number===8;
    const dots=[0,0,1,2,3,4,5,6,5,4,3,2,1];

    return (
      <g key={hi} onClick={()=>onHex(hi)}
        onMouseEnter={()=>setHovHex(hi)} onMouseLeave={()=>setHovHex(null)}
        style={{cursor:canRob?"crosshair":"default"}}>
        <polygon points={pts}
          fill={hex.terrain.color}
          stroke={hov&&canRob?"#FFD700":"#1a0a00"} strokeWidth={hov&&canRob?3:1.5}
          style={{filter:hov&&canRob?"brightness(1.15)":"none"}}/>
        {/* subtle inner ring */}
        <polygon points={hexCorners(cx,cy).map((c,i)=>{
          const a=Math.PI/180*(60*i);
          return `${cx+HEX_SIZE*0.82*Math.sin(a)},${cy-HEX_SIZE*0.82*Math.cos(a)}`;
        }).join(" ")} fill="none" stroke="rgba(0,0,0,0.1)" strokeWidth={1}/>

        {hex.number&&(
          <g>
            <circle cx={cx} cy={cy} r={18} fill="#f5e8c8" stroke="#8b6914" strokeWidth={1.5}
              style={{filter:"drop-shadow(0 1px 3px rgba(0,0,0,0.4))"}}/>
            <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle"
              fontSize={14} fontWeight="bold"
              fill={isRed?"#c0392b":"#2c1a00"}
              fontFamily="Georgia,serif">{hex.number}</text>
            {/* probability dots below number */}
            <text x={cx} y={cy+11} textAnchor="middle" dominantBaseline="middle"
              fontSize={5} fill={isRed?"#c0392b":"#5a3e00"}>
              {Array(dots[hex.number]||0).fill("•").join("")}
            </text>
          </g>
        )}

        {rob&&(
          <g>
            <ellipse cx={cx} cy={cy+13} rx={9} ry={4} fill="rgba(0,0,0,0.35)"/>
            <rect x={cx-5} y={cy-13} width={10} height={20} rx={3}
              fill="#333" stroke="#111" strokeWidth={1}/>
            <circle cx={cx} cy={cy-17} r={7}
              fill="#333" stroke="#111" strokeWidth={1}/>
            <text x={cx} y={cy-16} textAnchor="middle" dominantBaseline="middle"
              fontSize={8} fill="rgba(255,255,255,0.7)">👁</text>
          </g>
        )}
      </g>
    );
  });

  const svgPorts = PORTS.map((port,pi)=>{
    const{x:hx,y:hy}=hexPx(port.hexQ,port.hexR);
    const cx=BOARD_CX+hx,cy=BOARD_CY+hy;
    const corners=hexCorners(cx,cy);
    // The two edge corners
    const c1=corners[port.edge],c2=corners[(port.edge+1)%6];
    // Edge midpoint
    const mx=(c1.x+c2.x)/2,my=(c1.y+c2.y)/2;
    // Outward direction from hex center
    const dx=mx-cx,dy=my-cy,len=Math.hypot(dx,dy);
    const nx=dx/len,ny=dy/len;
    // Port badge center (outside the land hex)
    const DIST=22;
    const ox=mx+nx*DIST,oy=my+ny*DIST;

    const isRes=!!port.resource;
    const badgeColor=isRes?RES_COLOR[port.resource]:"#5c3d10";
    const label=isRes?"2:1":"3:1";
    const sub=isRes?RES_EMOJI[port.resource]:"ANY";

    return (
      <g key={pi}>
        {/* dock lines */}
        <line x1={c1.x} y1={c1.y} x2={ox} y2={oy}
          stroke="#9a7040" strokeWidth={2} strokeDasharray="4,3" opacity={0.8}/>
        <line x1={c2.x} y1={c2.y} x2={ox} y2={oy}
          stroke="#9a7040" strokeWidth={2} strokeDasharray="4,3" opacity={0.8}/>
        {/* dock posts */}
        <circle cx={c1.x} cy={c1.y} r={2.5} fill="#9a7040"/>
        <circle cx={c2.x} cy={c2.y} r={2.5} fill="#9a7040"/>
        {/* badge */}
        <circle cx={ox} cy={oy} r={14}
          fill={badgeColor} stroke="rgba(255,255,255,0.4)" strokeWidth={1.5}
          style={{filter:"drop-shadow(0 2px 4px rgba(0,0,0,0.7))"}}/>
        <text x={ox} y={oy-2.5} textAnchor="middle" dominantBaseline="middle"
          fontSize={7} fontWeight="bold" fill="white" fontFamily="Georgia,serif">{label}</text>
        <text x={ox} y={oy+5} textAnchor="middle" dominantBaseline="middle"
          fontSize={isRes?9:6} fill="rgba(255,255,255,0.9)" fontFamily="Georgia,serif">{sub}</text>
      </g>
    );
  });

  const svgEdges = Object.values(state.edges).map(e=>{
    const hint=edgeHint(e.id),hov=hovEdge===e.id;
    if(e.road){
      return(
        <line key={e.id} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2}
          stroke={PLAYER_COLORS[e.owner]} strokeWidth={7} strokeLinecap="round"
          style={{filter:"drop-shadow(0 1px 3px rgba(0,0,0,0.7))"}}/>
      );
    }
    return(
      <line key={e.id} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2}
        stroke={hint?(hov?cur.color:`${cur.color}60`):"transparent"}
        strokeWidth={hint?(hov?7:5):9} strokeLinecap="round"
        strokeDasharray={hint?"5,3":undefined}
        style={{cursor:hint?"pointer":"default"}}
        onClick={()=>onEdge(e.id)}
        onMouseEnter={()=>setHovEdge(e.id)}
        onMouseLeave={()=>setHovEdge(null)}
      />
    );
  });

  const svgVtxs = Object.values(state.vertices).map(v=>{
    const hint=vtxHint(v.id),hov=hovVtx===v.id;
    const onEnter=()=>setHovVtx(v.id),onLeave=()=>setHovVtx(null);

    if(v.building){
      const col=PLAYER_COLORS[v.owner];
      if(v.building==="CITY"){
        const s=10;
        return(
          <polygon key={v.id}
            points={`${v.x-s},${v.y+s} ${v.x+s},${v.y+s} ${v.x+s},${v.y-s*0.3} ${v.x+s*0.35},${v.y-s} ${v.x-s},${v.y-s*0.3}`}
            fill={col} stroke="white" strokeWidth={1.5}
            style={{filter:"drop-shadow(0 2px 4px rgba(0,0,0,0.6))",cursor:hint?"pointer":"default"}}
            onClick={()=>onVertex(v.id)} onMouseEnter={onEnter} onMouseLeave={onLeave}/>
        );
      }
      const s=8;
      return(
        <polygon key={v.id}
          points={`${v.x-s},${v.y+s} ${v.x+s},${v.y+s} ${v.x},${v.y-s}`}
          fill={col} stroke="white" strokeWidth={1.5}
          style={{filter:"drop-shadow(0 2px 3px rgba(0,0,0,0.55))",cursor:hint?"pointer":"default"}}
          onClick={()=>onVertex(v.id)} onMouseEnter={onEnter} onMouseLeave={onLeave}/>
      );
    }
    if(hint){
      return(
        <circle key={v.id} cx={v.x} cy={v.y} r={hov?10:7}
          fill={hov?cur.color:`${cur.color}80`} stroke="white" strokeWidth={1.5}
          style={{cursor:"pointer",filter:hov?"drop-shadow(0 0 7px gold)":"none",transition:"r 0.1s"}}
          onClick={()=>onVertex(v.id)} onMouseEnter={onEnter} onMouseLeave={onLeave}/>
      );
    }
    return(
      <circle key={v.id} cx={v.x} cy={v.y} r={3}
        fill="rgba(255,255,255,0.1)"
        onMouseEnter={onEnter} onMouseLeave={onLeave}/>
    );
  });

  // ── FULL RENDER ──────────────────────────────────────
  return (
    <div style={{
      minHeight:"100vh",
      background:"linear-gradient(155deg,#0b1526 0%,#1a2e4a 55%,#0b1526 100%)",
      fontFamily:"'Palatino Linotype',Georgia,serif",
      color:"#f0e6d3",
      display:"flex",flexDirection:"column",alignItems:"center",
      padding:"12px 8px",
    }}>
      <h1 style={{
        fontSize:28,fontWeight:900,letterSpacing:8,textTransform:"uppercase",margin:"0 0 2px 0",
        background:"linear-gradient(90deg,#c9a84c,#f5d780,#c9a84c)",
        WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent",
      }}>CATAN</h1>
      <div style={{fontSize:9,letterSpacing:5,color:"#6a5030",marginBottom:12}}>GAME ENGINE</div>

      <div style={{display:"flex",gap:14,width:"100%",maxWidth:1080,flexWrap:"wrap",justifyContent:"center",alignItems:"flex-start"}}>

        {/* ── BOARD ── */}
        <div style={{borderRadius:16,overflow:"hidden",border:"2px solid #3a2010",
          boxShadow:"0 8px 48px rgba(0,0,0,0.8)",background:"#0e3d70",flexShrink:0}}>
          <svg width={BOARD_W} height={BOARD_H}>
            <defs>
              <radialGradient id="ocean" cx="50%" cy="50%" r="75%">
                <stop offset="0%" stopColor="#1a65b5"/>
                <stop offset="100%" stopColor="#0b3260"/>
              </radialGradient>
            </defs>
            <rect width={BOARD_W} height={BOARD_H} fill="url(#ocean)"/>
            {/* subtle hexagonal frame */}
            {Array.from({length:6},(_,i)=>{
              const a=Math.PI/180*(60*i+30);
              const r=268;
              return{x:BOARD_CX+r*Math.cos(a),y:BOARD_CY+r*Math.sin(a)};
            }).reduce((acc,p,i,arr)=>acc+(i===0?`M${p.x},${p.y} `:`L${p.x},${p.y} `)+(i===5?"Z":""),"")}
            <path d={Array.from({length:6},(_,i)=>{
              const a=Math.PI/180*(60*i+30),r=268;
              return(i===0?"M":"L")+`${BOARD_CX+r*Math.cos(a)},${BOARD_CY+r*Math.sin(a)}`;
            }).join(" ")+"Z"}
              fill="none" stroke="rgba(201,168,76,0.15)" strokeWidth={10}/>

            {svgHexes}
            {svgPorts}
            {svgEdges}
            {svgVtxs}
          </svg>
        </div>

        {/* ── SIDEBAR ── */}
        <div style={{display:"flex",flexDirection:"column",gap:10,minWidth:230,flex:1,maxWidth:300}}>

          {/* Status */}
          <div style={{
            background:"rgba(255,255,255,0.05)",borderRadius:10,padding:"10px 14px",
            border:"1px solid rgba(201,168,76,0.3)",fontSize:13,color:"#f0d080",minHeight:42,
          }}>{statusMsg()}</div>

          {/* Lobby */}
          {state.phase==="LOBBY"&&(
            <div style={{display:"flex",flexDirection:"column",gap:8}}>
              <div style={{fontSize:10,letterSpacing:3,color:"#7a6040"}}>PLAYERS</div>
              <div style={{display:"flex",gap:6}}>
                {[2,3,4].map(n=>(
                  <button key={n} onClick={()=>setState(()=>initState(n))}
                    style={{flex:1,padding:"10px 0",borderRadius:8,border:"none",cursor:"pointer",
                      background:state.nPlayers===n?"#c9a84c":"rgba(255,255,255,0.07)",
                      color:state.nPlayers===n?"#1a0f00":"#f0e6d3",
                      fontWeight:"bold",fontSize:18,fontFamily:"inherit"}}>{n}</button>
                ))}
              </div>
              <button onClick={startGame} style={{
                padding:"12px 0",borderRadius:10,border:"2px solid #c9a84c",
                background:"linear-gradient(135deg,#c9a84c,#7a4e0a)",
                color:"#1a0f00",fontWeight:900,fontSize:15,cursor:"pointer",
                fontFamily:"inherit",letterSpacing:3,
              }}>START GAME</button>
            </div>
          )}

          {/* Dice */}
          {state.phase==="PLAYING"&&(
            <div style={{display:"flex",gap:10,alignItems:"center"}}>
              {[0,1].map(i=>(
                <div key={i} style={{width:46,height:46,borderRadius:10,
                  background:state.dice[i]?"#f5f0e8":"rgba(255,255,255,0.06)",
                  border:"2px solid #4a3820",
                  display:"flex",alignItems:"center",justifyContent:"center",
                  fontSize:26,color:"#2c1a00",boxShadow:"0 3px 8px rgba(0,0,0,0.5)"}}>
                  {state.dice[i]?["⚀","⚁","⚂","⚃","⚄","⚅"][state.dice[i]-1]:"?"}
                </div>
              ))}
              <div style={{flex:1,textAlign:"center",fontSize:20,fontWeight:"bold",color:"#f0d080"}}>
                {state.diceRoll?`= ${state.diceRoll}`:""}
              </div>
              {!state.diceRoll&&!state.pendingRobber&&(
                <Btn label="🎲 ROLL" onClick={rollDice} accent/>
              )}
            </div>
          )}

          {state.phase==="PLAYING"&&state.diceRoll&&!state.pendingRobber&&(
            <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
              <Btn label="Buy Dev" onClick={buyDev}
                disabled={!canAfford(cur,BUILDING_COSTS.DEV_CARD)||!state.devDeck.length}/>
              <Btn label="⚔️ Knight" onClick={playKnight}
                disabled={cur.devPlayedThisTurn||!cur.devCards.some(c=>c.type==="KNIGHT"&&!c.newThisTurn)}/>
              <Btn label="End Turn ›" onClick={endTurn} accent/>
            </div>
          )}

          {/* Players */}
          {state.players.map((p,i)=>{
            const vp=calcVP(p,state),active=i===state.turn&&state.phase!=="LOBBY";
            return(
              <div key={i} style={{borderRadius:10,padding:"10px 12px",
                background:active?`${p.color}18`:"rgba(255,255,255,0.03)",
                border:`2px solid ${active?p.color:"transparent"}`,transition:"all 0.2s"}}>
                <div style={{display:"flex",justifyContent:"space-between",marginBottom:6}}>
                  <span style={{fontWeight:"bold",fontSize:13,color:p.color,letterSpacing:1}}>{p.name}</span>
                  <span style={{fontSize:12,color:"#f0d080",fontWeight:"bold"}}>⭐ {vp} VP</span>
                </div>
                <div style={{display:"flex",flexWrap:"wrap",gap:4,marginBottom:5}}>
                  {RESOURCES.map(r=>{
                    const amt=p.resources[r]||0,ratio=bestRatio(i,r,state.vertices);
                    return(
                      <div key={r} style={{background:"rgba(0,0,0,0.3)",borderRadius:6,padding:"2px 7px",
                        fontSize:11,display:"flex",alignItems:"center",gap:3,
                        opacity:amt===0?0.3:1,
                        border:ratio<4?`1px solid ${RES_COLOR[r]}55`:"none"}}>
                        <span>{RES_EMOJI[r]}</span>
                        <span style={{color:"#f0e6d3",fontWeight:"bold"}}>{amt}</span>
                        {ratio<4&&<span style={{fontSize:8,color:"#c9a84c"}}>{ratio}:1</span>}
                      </div>
                    );
                  })}
                </div>
                <div style={{display:"flex",gap:7,fontSize:11,color:"#7a6040",flexWrap:"wrap"}}>
                  <span>🏘️{5-p.settlements}</span><span>🏙️{4-p.cities}</span><span>🛣️{15-p.roads}</span>
                  {p.devCards.length>0&&<span>🃏{p.devCards.length}</span>}
                  {p.hasLargestArmy&&<span style={{color:"#f0d080"}}>⚔️LA</span>}
                  {p.hasLongestRoute&&<span style={{color:"#f0d080"}}>🛤️LR</span>}
                </div>
              </div>
            );
          })}

          {/* Supply */}
          <div style={{background:"rgba(0,0,0,0.25)",borderRadius:10,padding:"8px 12px",
            border:"1px solid rgba(255,255,255,0.05)",fontSize:11}}>
            <div style={{fontSize:9,letterSpacing:2,color:"#c9a84c",fontWeight:"bold",marginBottom:4}}>SUPPLY</div>
            <div style={{display:"flex",gap:8,flexWrap:"wrap",color:"#9a8060"}}>
              {RESOURCES.map(r=><span key={r}>{RES_EMOJI[r]}{state.supply[r]}</span>)}
              <span>🃏{state.devDeck.length}</span>
            </div>
          </div>

          {/* Log */}
          <div ref={logRef} style={{overflowY:"auto",maxHeight:140,
            background:"rgba(0,0,0,0.3)",borderRadius:10,padding:"8px 10px",
            fontSize:11,lineHeight:1.8,border:"1px solid rgba(255,255,255,0.04)"}}>
            {state.log.map((l,i)=>(
              <div key={i} style={{color:i===state.log.length-1?"#f0d080":"#7a6040"}}>{l}</div>
            ))}
          </div>

          <div style={{fontSize:10,color:"#4a3020",lineHeight:2,padding:"0 2px"}}>
            <div>• Vertex dots → place/upgrade settlements</div>
            <div>• Dashed edges → place roads</div>
            <div>• Port badges show your trading rate</div>
            <div>• Red numbers (6,8) produce most often</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Btn({label,onClick,disabled,accent}){
  return(
    <button onClick={onClick} disabled={disabled} style={{
      padding:"8px 14px",borderRadius:8,border:"none",
      cursor:disabled?"not-allowed":"pointer",
      background:disabled?"rgba(255,255,255,0.04)":accent?"linear-gradient(135deg,#c9a84c,#7a4e0a)":"rgba(255,255,255,0.09)",
      color:disabled?"#444":accent?"#1a0f00":"#f0e6d3",
      fontWeight:"bold",fontFamily:"inherit",fontSize:12,flexGrow:1,transition:"all 0.15s",
    }}>{label}</button>
  );
}