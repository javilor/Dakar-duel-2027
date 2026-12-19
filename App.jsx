import React, { useEffect, useState } from "react";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "./firebase";

const STATE_REF = doc(db, "game", "state");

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
  coin: null,
  picks: { coches: [[], []], motos: [[], []] },
  teams: { coches: [null, null], motos: [null, null] },
  subs: { coches: [null, null], motos: [null, null] },
  swaps: [],
  caps: {},
  res: {},
  src: {},
  fin: { coches: [], motos: [] },
  auto: { at: null, last: null, note: "Sin actualizaciones automáticas todavía" },
};

export default function App() {
  const [state, setState] = useState(DEFAULT_STATE);
  const [status, setStatus] = useState("Conectando con Firebase...");
  const [tab, setTab] = useState("marcador");

  useEffect(() => {
    const unsub = onSnapshot(
      STATE_REF,
      (snap) => {
        if (snap.exists() && snap.data().json) {
          try {
            setState(JSON.parse(snap.data().json));
            setStatus("Sincronizado en tiempo real");
          } catch {
            setStatus("Error al leer los datos");
          }
        } else {
          setStatus("Listo (sin datos guardados aún)");
        }
      },
      (err) => {
        setStatus("Error de conexión: " + err.message);
      }
    );
    return () => unsub();
  }, []);

  async function saveState(next) {
    setState(next);
    try {
      await setDoc(STATE_REF, { json: JSON.stringify(next), at: Date.now() });
      setStatus("Guardado en la nube");
    } catch (err) {
      setStatus("Error al guardar: " + err.message);
    }
  }

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900 pb-12">
      <header className="bg-stone-900 text-amber-50 p-4 shadow">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Dakar 2027 · Juego</h1>
            <p className="text-xs text-stone-300">{status}</p>
          </div>
          <button
            onClick={() => saveState(state)}
            className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white"
          >
            Guardar
          </button>
        </div>
      </header>

      <nav className="bg-white border-b border-stone-200 sticky top-0 z-10 overflow-x-auto">
        <div className="max-w-3xl mx-auto flex">
          {[
            ["marcador", "Marcador"],
            ["pilotos", "Pilotos"],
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
        {tab === "marcador" && (
          <section className="bg-white rounded-xl p-4 shadow-sm border border-stone-200 space-y-3">
            <h2 className="text-lg font-bold">Marcador</h2>
            <p className="text-sm text-stone-600">
              Conexión correcta con <strong>dakar-2027</strong> en Firestore. Aquí se irán
              mostrando las puntuaciones etapa a etapa.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {state.players.map((p, idx) => (
                <div key={idx} className="p-3 rounded-lg bg-stone-50 border border-stone-200">
                  <input
                    value={p}
                    onChange={(e) => {
                      const next = structuredClone(state);
                      next.players[idx] = e.target.value;
                      setState(next);
                    }}
                    className="w-full font-semibold bg-transparent border-b border-stone-300 focus:outline-none focus:border-amber-600 pb-1"
                  />
                  <div className="text-2xl font-bold mt-2 text-amber-700">0 pts</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === "pilotos" && (
          <section className="bg-white rounded-xl p-4 shadow-sm border border-stone-200 space-y-4">
            <h2 className="text-lg font-bold">Lista de pilotos cargada</h2>
            <div>
              <h3 className="font-semibold text-sm text-stone-700 mb-2">
                Coches Ultimate ({state.pool.coches.length})
              </h3>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                {state.pool.coches.map((r) => (
                  <li key={r.id} className="p-2 rounded bg-stone-50 border border-stone-200 flex justify-between">
                    <span>{r.n} <span className="text-stone-500">({r.t})</span></span>
                    {r.num ? <span className="font-mono text-xs text-stone-500">#{r.num}</span> : null}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-sm text-stone-700 mb-2">
                Motos ({state.pool.motos.length})
              </h3>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                {state.pool.motos.map((r) => (
                  <li key={r.id} className="p-2 rounded bg-stone-50 border border-stone-200 flex justify-between">
                    <span>{r.n} <span className="text-stone-500">({r.t})</span></span>
                    {r.num ? <span className="font-mono text-xs text-stone-500">#{r.num}</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {tab === "reglas" && (
          <section className="bg-white rounded-xl p-4 shadow-sm border border-stone-200 space-y-2 text-sm text-stone-700">
            <h2 className="text-lg font-bold text-stone-900">Resumen de reglas</h2>
            <p>3 titulares + 1 suplente en coches (Ultimate) y 3 titulares + 1 suplente en motos.</p>
            <p>Puntúa el top 10 de cada etapa (10 a 1 pt). El capitán suma +2 solo si gana la etapa.</p>
            <p>Podio final: 25 / 20 / 15 pts. Suplente gratis; fichaje extra: 15 pts (top 10) o 5 pts.</p>
          </section>
        )}
      </main>
    </div>
  );
}
