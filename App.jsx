import React, { useEffect, useState, useMemo } from "react";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "./firebase";

const STATE_REF = doc(db, "game", "state");

const STAGES = [
  { id: "prologo", label: "Prólogo" },
  ...Array.from({ length: 13 }, (_, i) => ({
    id: `e${i + 1}`,
    label: `Etapa ${i + 1}`,
  })),
];

const STAGE_POINTS = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
const PODIUM_POINTS = [25, 20, 15];

const DEFAULT_STATE = {
  players: ["Jugador 1", "Jugador 2"],
  pool: {
    coches: [
      { id: "c224", n: "Al-Attiyah", t: "Ford", num: 224 },
      { id: "c225", n: "Sainz", t: "Ford", num: 225 },
      { id: "c226", n: "Ekström", t: "Ford", num: 226 },
      { id: "c227", n: "Roma", t: "Ford", num: 227 },
      { id: "c228", n: "Guthrie Jr.", t: "Ford", num: 228 },
      { id: "c214", n: "Alonso", t: "Aston Martin", num: 214 },
      { id: "c219", n: "Loeb", t: "Aston Martin", num: 219 },
      { id: "c223", n: "Moraes", t: "Aston Martin", num: 223 },
      { id: "c202", n: "Lategan", t: "Toyota", num: 202 },
      { id: "c203", n: "Quintero", t: "Toyota", num: 203 },
      { id: "c_variawa", n: "Variawa", t: "Toyota", num: null },
      { id: "c_miura", n: "Miura", t: "Toyota", num: null },
      { id: "c201", n: "Al-Rajhi", t: "Otros", num: 201 },
      { id: "c215", n: "de Villiers", t: "Otros", num: 215 },
      { id: "c218", n: "Cavigliasso", t: "Otros", num: 218 },
      { id: "c247", n: "K. Benavides", t: "Otros", num: 247 },
      { id: "c_krist", n: "Kristoffersson", t: "Otros", num: null },
    ],
    motos: [
      { id: "m77", n: "L. Benavides", t: "KTM", num: 77 },
      { id: "m_sanders", n: "Sanders", t: "KTM", num: null },
      { id: "m_canet", n: "Canet", t: "KTM", num: null },
      { id: "m_brabec", n: "Brabec", t: "Honda", num: null },
      { id: "m_schareina", n: "Schareina", t: "Honda", num: null },
      { id: "m_vanbeveren", n: "Van Beveren", t: "Honda", num: null },
      { id: "m_howes", n: "Howes", t: "Honda", num: null },
      { id: "m_branch", n: "Branch", t: "Hero", num: null },
      { id: "m_cornejo", n: "Cornejo", t: "Hero", num: null },
      { id: "m_docherty", n: "Docherty", t: "Hero", num: null },
      { id: "m_santolino", n: "Santolino", t: "Otros", num: null },
      { id: "m29", n: "Rostan", t: "Otros", num: 29 },
      { id: "m34", n: "Gyenes", t: "Otros", num: 34 },
      { id: "m50", n: "Duplessis", t: "Otros", num: 50 },
    ],
  },
  // 3 titulares por jugador y categoría
  picks: { coches: [[], []], motos: [[], []] },
  // 1 suplente por jugador y categoría
  subs: { coches: [null, null], motos: [null, null] },
  // Pilotos retirados por abandono/lesión
  retired: [],
  // Historial de reemplazos: { id, playerIdx, cat, outId, inId, type, penalty, date }
  swaps: [],
  // Capitanes: caps[stageId][cat] = [p0RiderId, p1RiderId]
  caps: {},
  // Resultados por etapa: res[stageId][cat] = [id1, id2, ..., id10]
  res: {},
  // Podio final: fin[cat] = [id1, id2, id3]
  fin: { coches: ["", "", ""], motos: ["", "", ""] },
  auto: { at: null, note: "Sin sincronización automática aún" },
};

function mergeWithDefaults(raw) {
  return {
    ...DEFAULT_STATE,
    ...raw,
    players: raw?.players?.length === 2 ? raw.players : DEFAULT_STATE.players,
    pool: {
      coches: raw?.pool?.coches || DEFAULT_STATE.pool.coches,
      motos: raw?.pool?.motos || DEFAULT_STATE.pool.motos,
    },
    picks: {
      coches: raw?.picks?.coches || [[], []],
      motos: raw?.picks?.motos || [[], []],
    },
    subs: {
      coches: raw?.subs?.coches || [null, null],
      motos: raw?.subs?.motos || [null, null],
    },
    retired: Array.isArray(raw?.retired) ? raw.retired : [],
    swaps: Array.isArray(raw?.swaps) ? raw.swaps : [],
    caps: raw?.caps || {},
    res: raw?.res || {},
    fin: {
      coches: raw?.fin?.coches?.length === 3 ? raw.fin.coches : ["", "", ""],
      motos: raw?.fin?.motos?.length === 3 ? raw.fin.motos : ["", "", ""],
    },
    auto: raw?.auto || DEFAULT_STATE.auto,
  };
}

export default function App() {
  const [state, setState] = useState(DEFAULT_STATE);
  const [status, setStatus] = useState("Conectando con Firebase...");
  const [tab, setTab] = useState("marcador");

  // Estados locales de formularios
  const [draftPlayer, setDraftPlayer] = useState(0);
  const [draftCat, setDraftCat] = useState("coches");
  const [newRiderName, setNewRiderName] = useState("");
  const [newRiderTeam, setNewRiderTeam] = useState("");
  const [newRiderNum, setNewRiderNum] = useState("");

  // Estado de reemplazos
  const [swapPlayer, setSwapPlayer] = useState(0);
  const [swapCat, setSwapCat] = useState("coches");
  const [swapOutId, setSwapOutId] = useState("");
  const [swapType, setSwapType] = useState("suplente"); // suplente | top10 | resto
  const [swapInId, setSwapInId] = useState("");

  // Estado de etapas
  const [activeStage, setActiveStage] = useState("prologo");
  const [stageCat, setStageCat] = useState("coches");

  useEffect(() => {
    const unsub = onSnapshot(
      STATE_REF,
      (snap) => {
        if (snap.exists() && snap.data().json) {
          try {
            setState(mergeWithDefaults(JSON.parse(snap.data().json)));
            setStatus("Sincronizado en tiempo real");
          } catch {
            setStatus("Error al leer datos de Firebase");
          }
        } else {
          setStatus("Conectado (aún sin partida guardada)");
        }
      },
      (err) => {
        setStatus("Error Firebase: " + err.message);
      }
    );
    return () => unsub();
  }, []);

  async function saveState(next) {
    setState(next);
    setStatus("Guardando...");
    try {
      await setDoc(STATE_REF, { json: JSON.stringify(next), at: Date.now() });
      setStatus("Guardado en la nube");
    } catch (err) {
      setStatus("Error al guardar: " + err.message);
    }
  }

  const riderMap = useMemo(() => {
    const m = {};
    for (const r of state.pool.coches) m[r.id] = r;
    for (const r of state.pool.motos) m[r.id] = r;
    return m;
  }, [state.pool]);

  // Cálculo completo del marcador
  const scores = useMemo(() => {
    const res = [0, 1].map(() => ({
      coches: 0,
      motos: 0,
      capitan: 0,
      podio: 0,
      penalizaciones: 0,
      total: 0,
    }));

    for (const st of STAGES) {
      for (const cat of ["coches", "motos"]) {
        const top10 = state.res?.[st.id]?.[cat] || [];
        const stageCaps = state.caps?.[st.id]?.[cat] || [null, null];

        [0, 1].forEach((pIdx) => {
          const team = state.picks[cat][pIdx] || [];
          top10.forEach((riderId, pos) => {
            if (riderId && team.includes(riderId)) {
              res[pIdx][cat] += STAGE_POINTS[pos] || 0;
            }
          });
          if (top10[0] && stageCaps[pIdx] && stageCaps[pIdx] === top10[0]) {
            res[pIdx].capitan += 2;
          }
        });
      }
    }

    for (const cat of ["coches", "motos"]) {
      const podium = state.fin?.[cat] || [];
      [0, 1].forEach((pIdx) => {
        const team = state.picks[cat][pIdx] || [];
        podium.forEach((riderId, pos) => {
          if (riderId && team.includes(riderId)) {
            res[pIdx].podio += PODIUM_POINTS[pos] || 0;
          }
        });
      });
    }

    for (const sw of state.swaps) {
      if (sw.playerIdx === 0 || sw.playerIdx === 1) {
        res[sw.playerIdx].penalizaciones += sw.penalty || 0;
      }
    }

    [0, 1].forEach((pIdx) => {
      res[pIdx].total =
        res[pIdx].coches +
        res[pIdx].motos +
        res[pIdx].capitan +
        res[pIdx].podio -
        res[pIdx].penalizaciones;
    });

    return res;
  }, [state]);

  // Utilidades para equipos
  function getRiderOwner(cat, riderId) {
    for (const pIdx of [0, 1]) {
      if (state.picks[cat][pIdx].includes(riderId)) {
        return { pIdx, role: "Titular" };
      }
      if (state.subs[cat][pIdx] === riderId) {
        return { pIdx, role: "Suplente" };
      }
    }
    return null;
  }

  function togglePick(cat, pIdx, riderId, role) {
    const next = structuredClone(state);
    const owner = getRiderOwner(cat, riderId);

    // Si ya es de este jugador en este rol, quitarlo
    if (role === "titular" && next.picks[cat][pIdx].includes(riderId)) {
      next.picks[cat][pIdx] = next.picks[cat][pIdx].filter((id) => id !== riderId);
      saveState(next);
      return;
    }
    if (role === "suplente" && next.subs[cat][pIdx] === riderId) {
      next.subs[cat][pIdx] = null;
      saveState(next);
      return;
    }

    // Si pertenece a otro jugador, no permitir
    if (owner && owner.pIdx !== pIdx) return;

    // Si estaba en el otro rol del mismo jugador, moverlo
    if (role === "titular") {
      if (next.picks[cat][pIdx].length >= 3) return;
      if (next.subs[cat][pIdx] === riderId) next.subs[cat][pIdx] = null;
      next.picks[cat][pIdx].push(riderId);
    } else {
      next.picks[cat][pIdx] = next.picks[cat][pIdx].filter((id) => id !== riderId);
      next.subs[cat][pIdx] = riderId;
    }
    saveState(next);
  }

  function addCustomRider(e) {
    e.preventDefault();
    if (!newRiderName.trim()) return;
    const next = structuredClone(state);
    const id = `${draftCat[0]}_${Date.now()}`;
    next.pool[draftCat].push({
      id,
      n: newRiderName.trim(),
      t: newRiderTeam.trim() || "Otros",
      num: newRiderNum ? Number(newRiderNum) : null,
    });
    setNewRiderName("");
    setNewRiderTeam("");
    setNewRiderNum("");
    saveState(next);
  }

  // Gestión de reemplazos por lesión/abandono
  function applyReplacement() {
    if (!swapOutId) return;
    const next = structuredClone(state);
    const currentTeam = next.picks[swapCat][swapPlayer];
    if (!currentTeam.includes(swapOutId)) return;

    let incomingId = "";
    let penalty = 0;

    if (swapType === "suplente") {
      incomingId = next.subs[swapCat][swapPlayer];
      if (!incomingId) return;
      next.subs[swapCat][swapPlayer] = null;
      penalty = 0;
    } else {
      incomingId = swapInId;
      if (!incomingId) return;
      penalty = swapType === "top10" ? 15 : 5;
    }

    // Sustituir en titulares
    next.picks[swapCat][swapPlayer] = currentTeam.map((id) =>
      id === swapOutId ? incomingId : id
    );

    if (!next.retired.includes(swapOutId)) {
      next.retired.push(swapOutId);
    }

    next.swaps.unshift({
      id: `sw_${Date.now()}`,
      playerIdx: swapPlayer,
      cat: swapCat,
      outId: swapOutId,
      inId: incomingId,
      type: swapType,
      penalty,
      date: new Date().toLocaleDateString("es-ES"),
    });

    setSwapOutId("");
    setSwapInId("");
    saveState(next);
  }

  function undoSwap(swapId) {
    const sw = state.swaps.find((s) => s.id === swapId);
    if (!sw) return;
    const next = structuredClone(state);
    next.picks[sw.cat][sw.playerIdx] = next.picks[sw.cat][sw.playerIdx].map(
      (id) => (id === sw.inId ? sw.outId : id)
    );
    if (sw.type === "suplente") {
      next.subs[sw.cat][sw.playerIdx] = sw.inId;
    }
    next.retired = next.retired.filter((id) => id !== sw.outId);
    next.swaps = next.swaps.filter((s) => s.id !== swapId);
    saveState(next);
  }

  // Etapas y resultados
  function updateStagePos(stageId, cat, posIndex, riderId) {
    const next = structuredClone(state);
    if (!next.res[stageId]) next.res[stageId] = { coches: [], motos: [] };
    if (!next.res[stageId][cat]) next.res[stageId][cat] = Array(10).fill("");
    while (next.res[stageId][cat].length < 10) next.res[stageId][cat].push("");
    next.res[stageId][cat][posIndex] = riderId;
    saveState(next);
  }

  function updateCaptain(stageId, cat, pIdx, riderId) {
    const next = structuredClone(state);
    if (!next.caps[stageId]) next.caps[stageId] = { coches: [null, null], motos: [null, null] };
    if (!next.caps[stageId][cat]) next.caps[stageId][cat] = [null, null];
    next.caps[stageId][cat][pIdx] = riderId || null;
    saveState(next);
  }

  function updatePodium(cat, posIndex, riderId) {
    const next = structuredClone(state);
    next.fin[cat][posIndex] = riderId;
    saveState(next);
  }

  const availableFreeAgents = useMemo(() => {
    return state.pool[swapCat].filter(
      (r) => !getRiderOwner(swapCat, r.id) && !state.retired.includes(r.id)
    );
  }, [state, swapCat]);

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900 pb-14">
      <header className="bg-stone-900 text-amber-50 p-4 shadow">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Dakar 2027 · Fantasy</h1>
            <p className="text-xs text-stone-300">{status}</p>
          </div>
          <button
            onClick={() => saveState(state)}
            className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white shrink-0"
          >
            Guardar
          </button>
        </div>
      </header>

      <nav className="bg-white border-b border-stone-200 sticky top-0 z-10 overflow-x-auto">
        <div className="max-w-3xl mx-auto flex">
          {[
            ["marcador", "Marcador"],
            ["equipos", "Equipos"],
            ["reemplazos", "Reemplazos"],
            ["etapas", "Etapas"],
            ["reglas", "Reglas"],
          ].map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 ${
                tab === key
                  ? "border-amber-600 text-amber-700"
                  : "border-transparent text-stone-600 hover:text-stone-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </nav>

      <main className="max-w-3xl mx-auto p-4 space-y-4">
        {/* ==================== MARCADOR ==================== */}
        {tab === "marcador" && (
          <section className="space-y-4">
            <div className="bg-white rounded-xl p-4 shadow-sm border border-stone-200 space-y-3">
              <h2 className="text-lg font-bold">Clasificación y Jugadores</h2>
              <p className="text-xs text-stone-500">
                Puedes escribir vuestros nombres directamente aquí y se guardan al salir del campo o pulsar Guardar.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[0, 1].map((idx) => (
                  <div key={idx} className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
                    <label className="text-[11px] uppercase font-semibold text-stone-400">
                      Nombre Jugador {idx + 1}
                    </label>
                    <input
                      value={state.players[idx]}
                      onChange={(e) => {
                        const next = structuredClone(state);
                        next.players[idx] = e.target.value;
                        setState(next);
                      }}
                      onBlur={() => saveState(state)}
                      className="w-full font-bold text-lg bg-white px-2.5 py-1.5 rounded border border-stone-300 focus:outline-none focus:border-amber-600"
                    />
                    <div className="text-3xl font-extrabold text-amber-700 pt-1">
                      {scores[idx].total} pts
                    </div>
                    <div className="text-xs text-stone-600 grid grid-cols-2 gap-1 pt-1 border-t border-stone-200">
                      <span>Coches: <strong>{scores[idx].coches}</strong></span>
                      <span>Motos: <strong>{scores[idx].motos}</strong></span>
                      <span>Capitanes: <strong>+{scores[idx].capitan}</strong></span>
                      <span>Podio final: <strong>+{scores[idx].podio}</strong></span>
                      <span className="col-span-2 text-red-700">
                        Penalizaciones fichajes: <strong>-{scores[idx].penalizaciones}</strong>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 shadow-sm border border-stone-200 space-y-3">
              <h3 className="font-bold text-base">Resumen de alineaciones</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[0, 1].map((pIdx) => (
                  <div key={pIdx} className="p-3 rounded-lg bg-stone-50 border border-stone-200 space-y-2">
                    <div className="font-bold text-stone-800">{state.players[pIdx]}</div>
                    {["coches", "motos"].map((cat) => (
                      <div key={cat} className="text-xs space-y-1">
                        <div className="uppercase font-semibold text-amber-700">{cat}</div>
                        <div>
                          <span className="text-stone-500">Titulares: </span>
                          {state.picks[cat][pIdx].length > 0
                            ? state.picks[cat][pIdx].map((id) => riderMap[id]?.n || id).join(", ")
                            : "Sin elegir"}
                        </div>
                        <div>
                          <span className="text-stone-500">Suplente: </span>
                          {state.subs[cat][pIdx]
                            ? riderMap[state.subs[cat][pIdx]]?.n
                            : "Sin suplente / usado"}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ==================== EQUIPOS / SELECCIÓN ==================== */}
        {tab === "equipos" && (
          <section className="space-y-4">
            <div className="bg-white rounded-xl p-4 shadow-sm border border-stone-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">Elegir corredores</h2>
                <div className="flex gap-1 bg-stone-100 p-1 rounded-lg">
                  {[0, 1].map((idx) => (
                    <button
                      key={idx}
                      onClick={() => setDraftPlayer(idx)}
                      className={`px-3 py-1.5 rounded text-xs font-semibold ${
                        draftPlayer === idx
                          ? "bg-stone-900 text-white"
                          : "text-stone-600 hover:text-stone-900"
                      }`}
                    >
                      {state.players[idx]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                {["coches", "motos"].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setDraftCat(cat)}
                    className={`flex-1 py-2 rounded-lg text-sm font-semibold border ${
                      draftCat === cat
                        ? "bg-amber-600 text-white border-amber-600"
                        : "bg-white text-stone-700 border-stone-300"
                    }`}
                  >
                    {cat === "coches" ? "Coches Ultimate" : "Motos"} (
                    {state.picks[cat][draftPlayer].length}/3 +{" "}
                    {state.subs[cat][draftPlayer] ? "1" : "0"} sup.)
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                {state.pool[draftCat].map((r) => {
                  const owner = getRiderOwner(draftCat, r.id);
                  const isRetired = state.retired.includes(r.id);
                  const isMineTitular = owner?.pIdx === draftPlayer && owner.role === "Titular";
                  const isMineSub = owner?.pIdx === draftPlayer && owner.role === "Suplente";
                  const isOther = owner && owner.pIdx !== draftPlayer;

                  return (
                    <div
                      key={r.id}
                      className={`p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-sm ${
                        isRetired
                          ? "bg-red-50 border-red-200 opacity-70"
                          : isOther
                          ? "bg-stone-100 border-stone-200 opacity-65"
                          : isMineTitular || isMineSub
                          ? "bg-amber-50 border-amber-300"
                          : "bg-white border-stone-200"
                      }`}
                    >
                      <div>
                        <span className="font-semibold">{r.n}</span>{" "}
                        <span className="text-xs text-stone-500">({r.t})</span>
                        {r.num ? (
                          <span className="ml-1.5 font-mono text-xs text-stone-400">#{r.num}</span>
                        ) : null}
                        {isRetired && (
                          <span className="ml-2 text-[11px] font-bold text-red-700 bg-red-100 px-1.5 py-0.5 rounded">
                            ABANDONO
                          </span>
                        )}
                      </div>

                      {isOther ? (
                        <span className="text-xs font-medium text-stone-500">
                          De {state.players[owner.pIdx]} ({owner.role})
                        </span>
                      ) : (
                        <div className="flex gap-1.5">
                          <button
                            disabled={isRetired}
                            onClick={() => togglePick(draftCat, draftPlayer, r.id, "titular")}
                            className={`px-2.5 py-1 rounded text-xs font-semibold border ${
                              isMineTitular
                                ? "bg-amber-600 text-white border-amber-600"
                                : "bg-white text-stone-700 border-stone-300 hover:bg-stone-50"
                            }`}
                          >
                            {isMineTitular ? "✓ Titular" : "Titular"}
                          </button>
                          <button
                            disabled={isRetired}
                            onClick={() => togglePick(draftCat, draftPlayer, r.id, "suplente")}
                            className={`px-2.5 py-1 rounded text-xs font-semibold border ${
                              isMineSub
                                ? "bg-stone-800 text-white border-stone-800"
                                : "bg-white text-stone-700 border-stone-300 hover:bg-stone-50"
                            }`}
                          >
                            {isMineSub ? "✓ Suplente" : "Suplente"}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <form onSubmit={addCustomRider} className="pt-3 border-t border-stone-200 space-y-2">
                <div className="text-xs font-bold text-stone-600 uppercase">
                  Añadir piloto nuevo a {draftCat}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    placeholder="Nombre del piloto"
                    value={newRiderName}
                    onChange={(e) => setNewRiderName(e.target.value)}
                    className="sm:col-span-2 px-2.5 py-1.5 text-sm rounded border border-stone-300"
                  />
                  <input
                    placeholder="Equipo / Marca"
                    value={newRiderTeam}
                    onChange={(e) => setNewRiderTeam(e.target.value)}
                    className="px-2.5 py-1.5 text-sm rounded border border-stone-300"
                  />
                  <input
                    placeholder="Dorsal"
                    type="number"
                    value={newRiderNum}
                    onChange={(e) => setNewRiderNum(e.target.value)}
                    className="px-2.5 py-1.5 text-sm rounded border border-stone-300"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800"
                >
                  + Añadir a la lista
                </button>
              </form>
            </div>
          </section>
        )}

        {/* ==================== REEMPLAZOS (LESIÓN / ABANDONO) ==================== */}
        {tab === "reemplazos" && (
          <section className="space-y-4">
            <div className="bg-white rounded-xl p-4 shadow-sm border border-stone-200 space-y-4">
              <h2 className="text-lg font-bold">Reemplazo por lesión o abandono</h2>
              <p className="text-xs text-stone-600">
                Sustituye a un titular retirado por tu suplente (0 pts) o ficha a un piloto libre (-15 pts si está en el Top 10, -5 pts si no).
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Jugador</label>
                  <select
                    value={swapPlayer}
                    onChange={(e) => {
                      setSwapPlayer(Number(e.target.value));
                      setSwapOutId("");
                    }}
                    className="w-full p-2 rounded border border-stone-300 text-sm bg-white"
                  >
                    <option value={0}>{state.players[0]}</option>
                    <option value={1}>{state.players[1]}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Categoría</label>
                  <select
                    value={swapCat}
                    onChange={(e) => {
                      setSwapCat(e.target.value);
                      setSwapOutId("");
                      setSwapInId("");
                    }}
                    className="w-full p-2 rounded border border-stone-300 text-sm bg-white"
                  >
                    <option value="coches">Coches Ultimate</option>
                    <option value="motos">Motos</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Titular que abandona / se lesiona
                  </label>
                  <select
                    value={swapOutId}
                    onChange={(e) => setSwapOutId(e.target.value)}
                    className="w-full p-2 rounded border border-stone-300 text-sm bg-white"
                  >
                    <option value="">-- Seleccionar titular --</option>
                    {state.picks[swapCat][swapPlayer].map((id) => (
                      <option key={id} value={id}>
                        {riderMap[id]?.n || id} ({riderMap[id]?.t})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Tipo de reemplazo
                  </label>
                  <select
                    value={swapType}
                    onChange={(e) => setSwapType(e.target.value)}
                    className="w-full p-2 rounded border border-stone-300 text-sm bg-white"
                  >
                    <option value="suplente">
                      Subir suplente (Gratis · 0 pts) —{" "}
                      {state.subs[swapCat][swapPlayer]
                        ? riderMap[state.subs[swapCat][swapPlayer]]?.n
                        : "Ya usado / sin suplente"}
                    </option>
                    <option value="top10">Fichaje extra Top 10 (-15 pts)</option>
                    <option value="resto">Fichaje extra fuera Top 10 (-5 pts)</option>
                  </select>
                </div>
              </div>

              {swapType !== "suplente" && (
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Nuevo piloto libre a fichar
                  </label>
                  <select
                    value={swapInId}
                    onChange={(e) => setSwapInId(e.target.value)}
                    className="w-full p-2 rounded border border-stone-300 text-sm bg-white"
                  >
                    <option value="">-- Seleccionar piloto libre --</option>
                    {availableFreeAgents.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.n} ({r.t})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                onClick={applyReplacement}
                disabled={
                  !swapOutId ||
                  (swapType === "suplente" && !state.subs[swapCat][swapPlayer]) ||
                  (swapType !== "suplente" && !swapInId)
                }
                className="w-full py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:bg-stone-300 text-white font-semibold text-sm"
              >
                Confirmar reemplazo
              </button>
            </div>

            <div className="bg-white rounded-xl p-4 shadow-sm border border-stone-200 space-y-2">
              <h3 className="font-bold text-base">Historial de reemplazos</h3>
              {state.swaps.length === 0 ? (
                <p className="text-xs text-stone-500">No se ha realizado ningún reemplazo todavía.</p>
              ) : (
                <ul className="space-y-2">
                  {state.swaps.map((sw) => (
                    <li
                      key={sw.id}
                      className="p-2.5 rounded-lg bg-stone-50 border border-stone-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-bold">{state.players[sw.playerIdx]}</span> ({sw.cat}): sale{" "}
                        <span className="text-red-700 line-through">{riderMap[sw.outId]?.n}</span> → entra{" "}
                        <span className="text-emerald-700 font-semibold">{riderMap[sw.inId]?.n}</span>{" "}
                        <span className="text-stone-500">
                          ({sw.penalty > 0 ? `-${sw.penalty} pts` : "Gratis"} · {sw.date})
                        </span>
                      </div>
                      <button
                        onClick={() => undoSwap(sw.id)}
                        className="px-2 py-1 rounded border border-stone-300 bg-white text-stone-600 hover:text-red-700"
                      >
                        Deshacer
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        {/* ==================== ETAPAS, CAPITANES Y PODIO ==================== */}
        {tab === "etapas" && (
          <section className="space-y-4">
            <div className="bg-white rounded-xl p-4 shadow-sm border border-stone-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">Resultados y Capitanes</h2>
                <div className="flex gap-1">
                  {["coches", "motos"].map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setStageCat(cat)}
                      className={`px-3 py-1 rounded text-xs font-semibold ${
                        stageCat === cat ? "bg-amber-600 text-white" : "bg-stone-100 text-stone-700"
                      }`}
                    >
                      {cat === "coches" ? "Coches" : "Motos"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {STAGES.map((st) => (
                  <button
                    key={st.id}
                    onClick={() => setActiveStage(st.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border ${
                      activeStage === st.id
                        ? "bg-stone-900 text-white border-stone-900"
                        : "bg-white text-stone-700 border-stone-300"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
                <button
                  onClick={() => setActiveStage("podio")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border ${
                    activeStage === "podio"
                      ? "bg-amber-600 text-white border-amber-600"
                      : "bg-amber-50 text-amber-800 border-amber-300"
                  }`}
                >
                  Podio Final
                </button>
              </div>

              {activeStage === "podio" ? (
                <div className="space-y-3">
                  <h3 className="font-bold text-sm">Podio General Final ({stageCat})</h3>
                  {[0, 1, 2].map((pos) => (
                    <div key={pos} className="flex items-center gap-3">
                      <span className="w-24 text-xs font-bold text-stone-600">
                        {pos + 1}º ({PODIUM_POINTS[pos]} pts)
                      </span>
                      <select
                        value={state.fin[stageCat][pos] || ""}
                        onChange={(e) => updatePodium(stageCat, pos, e.target.value)}
                        className="flex-1 p-2 rounded border border-stone-300 text-sm bg-white"
                      >
                        <option value="">-- Sin asignar --</option>
                        {state.pool[stageCat].map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.n} ({r.t})
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 space-y-2">
                    <div className="text-xs font-bold text-amber-900">
                      Capitanes de la etapa (+2 pts solo si gana la etapa)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {[0, 1].map((pIdx) => (
                        <div key={pIdx}>
                          <label className="block text-[11px] text-stone-600 mb-1">
                            Capitán de {state.players[pIdx]}
                          </label>
                          <select
                            value={state.caps?.[activeStage]?.[stageCat]?.[pIdx] || ""}
                            onChange={(e) =>
                              updateCaptain(activeStage, stageCat, pIdx, e.target.value)
                            }
                            className="w-full p-1.5 rounded border border-amber-300 text-xs bg-white"
                          >
                            <option value="">-- Elegir capitán --</option>
                            {state.picks[stageCat][pIdx].map((id) => (
                              <option key={id} value={id}>
                                {riderMap[id]?.n || id}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-bold text-stone-600">
                      Top 10 de {STAGES.find((s) => s.id === activeStage)?.label} ({stageCat})
                    </div>
                    {STAGE_POINTS.map((pts, pos) => (
                      <div key={pos} className="flex items-center gap-2">
                        <span className="w-16 text-xs font-mono font-bold text-stone-500">
                          {pos + 1}º ({pts}p)
                        </span>
                        <select
                          value={state.res?.[activeStage]?.[stageCat]?.[pos] || ""}
                          onChange={(e) =>
                            updateStagePos(activeStage, stageCat, pos, e.target.value)
                          }
                          className="flex-1 p-1.5 rounded border border-stone-300 text-sm bg-white"
                        >
                          <option value="">-- Piloto --</option>
                          {state.pool[stageCat].map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.n} ({r.t})
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ==================== REGLAS ==================== */}
        {tab === "reglas" && (
          <section className="bg-white rounded-xl p-4 shadow-sm border border-stone-200 space-y-2 text-sm text-stone-700">
            <h2 className="text-lg font-bold text-stone-900">Reglas del juego</h2>
            <p><strong>Equipos:</strong> 3 titulares + 1 suplente en Coches Ultimate, y 3 titulares + 1 suplente en Motos.</p>
            <p><strong>Puntuación por etapa:</strong> Top 10 (10, 9, 8, 7, 6, 5, 4, 3, 2 y 1 punto).</p>
            <p><strong>Capitán:</strong> +2 puntos extra únicamente si gana la etapa (1º).</p>
            <p><strong>Podio general final:</strong> 25 pts (1º), 20 pts (2º) y 15 pts (3º).</p>
            <p><strong>Lesiones / Abandonos:</strong> Subir al suplente es gratis (0 pts). Un fichaje extra cuesta -15 pts si es Top 10 o -5 pts en el resto de casos.</p>
            <p className="text-xs text-stone-400 pt-2 border-t border-stone-200">
              Última sincronización automática: {state.auto?.note || "Sin ejecutar"}
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
