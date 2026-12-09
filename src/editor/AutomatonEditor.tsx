"use client";

import type { Core, ElementDefinition, StylesheetJson } from "cytoscape";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Result } from "../core/types";
import * as M from "./model";

interface Props {
  readonly draft: M.Draft;
  readonly onChange: (draft: M.Draft) => void;
}

type Selection = { kind: "state"; name: string } | { kind: "edge"; from: string; to: string } | null;
/** A new draft, or the result of an operation that may fail with a message. */
type Applicable = M.Draft | Result<M.Draft>;

const GHOST = "\u0000start";

const STYLE: StylesheetJson = [
  {
    selector: "node",
    style: {
      "text-valign": "center",
      "text-halign": "center",
      "background-color": "#ffffff",
      "border-width": 2,
      "border-color": "#334155",
      width: 48,
      height: 48,
      "font-size": 14,
      color: "#0f172a",
    },
  },
  { selector: "node[label]", style: { label: "data(label)" } },
  { selector: "node.start", style: { "background-color": "#e0f2fe" } },
  { selector: "node.accept", style: { "border-style": "double", "border-width": 7 } },
  { selector: "node:selected", style: { "border-color": "#2563eb" } },
  { selector: "node.pending", style: { "border-color": "#d97706", "border-width": 4 } },
  { selector: "node.ghost", style: { width: 1, height: 1, opacity: 0, events: "no" } },
  {
    selector: "edge",
    style: {
      "curve-style": "bezier",
      "target-arrow-shape": "triangle",
      width: 1.5,
      "line-color": "#475569",
      "target-arrow-color": "#475569",
      "font-size": 13,
      "text-background-color": "#ffffff",
      "text-background-opacity": 1,
      "text-background-padding": "2px",
      "loop-direction": "-45deg",
      "loop-sweep": "-60deg",
      "control-point-step-size": 50,
    },
  },
  { selector: "edge[label]", style: { label: "data(label)" } },
  { selector: "edge:selected", style: { "line-color": "#2563eb", "target-arrow-color": "#2563eb", width: 2.5 } },
  { selector: "edge.start-edge", style: { events: "no" } },
];

const round = (p: { x: number; y: number }): M.Point => ({ x: Math.round(p.x), y: Math.round(p.y) });

function elements(d: M.Draft): ElementDefinition[] {
  const nodes: ElementDefinition[] = d.states.map((s) => ({
    group: "nodes",
    data: { id: s, label: s },
    position: { ...(d.layout[s] ?? { x: 0, y: 0 }) },
    classes: [d.accept.includes(s) ? "accept" : "", d.start === s ? "start" : ""].join(" "),
  }));
  const startPos = d.start ? d.layout[d.start] : undefined;
  const ghost: ElementDefinition[] =
    d.start && startPos
      ? [
          { group: "nodes", data: { id: GHOST }, position: { x: startPos.x - 70, y: startPos.y }, classes: "ghost", selectable: false, grabbable: false },
          { group: "edges", data: { id: "start-edge", source: GHOST, target: d.start }, classes: "start-edge", selectable: false },
        ]
      : [];
  const edges: ElementDefinition[] = M.edgeLabels(d).map((e, i) => ({
    group: "edges",
    data: { id: `e${i}`, source: e.from, target: e.to, label: e.label, from: e.from, to: e.to },
  }));
  return [...nodes, ...ghost, ...edges];
}

export function AutomatonEditor({ draft, onChange }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const draftRef = useRef(draft);
  const onChangeRef = useRef(onChange);
  const modeRef = useRef<"move" | "connect">("move");
  const pendingRef = useRef<string | null>(null);
  const [mode, setModeState] = useState<"move" | "connect">("move");
  const [selection, setSelection] = useState<Selection>(null);
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    draftRef.current = draft;
    onChangeRef.current = onChange;
  }, [draft, onChange]);

  const apply = (r: Applicable) => {
    if ("ok" in r && !r.ok) return setMessage(r.errors[0]);
    setMessage("");
    onChangeRef.current("ok" in r ? r.value : r);
  };

  const askLabel = (from: string, to: string) => {
    const current = M.edgeLabels(draftRef.current).find((e) => e.from === from && e.to === to)?.label ?? "";
    const hint = draftRef.current.type === "nfa" ? " (use eps or ε for ε)" : "";
    const label = window.prompt(`Symbols on ${from} → ${to}, separated by commas${hint}. Leave empty to delete.`, current);
    if (label !== null) apply(M.setEdgeLabel(draftRef.current, from, to, label));
  };

  const setMode = (m: "move" | "connect") => {
    modeRef.current = m;
    pendingRef.current = null;
    cyRef.current?.nodes().removeClass("pending");
    setModeState(m);
    setMessage(m === "connect" ? "Tap the state the transition starts from." : "");
  };

  const needState = () => setMessage("Click a state in the diagram first.");

  const clearAll = () => {
    if (draft.states.length === 0 && draft.transitions.length === 0) return;
    if (!window.confirm("Remove all states and transitions?")) return;
    setSelection(null);
    apply(M.emptyDraft(draft.type, draft.alphabet));
  };

  useEffect(() => {
    let cancelled = false;
    let cy: Core | undefined;
    import("cytoscape").then(({ default: cytoscape }) => {
      if (cancelled || !container.current) return;
      cy = cytoscape({
        container: container.current,
        style: STYLE,
        layout: { name: "preset" },
        boxSelectionEnabled: false,
        minZoom: 0.3,
        maxZoom: 2.5,
      });
      cyRef.current = cy;
      cy.on("dbltap", (e) => {
        if (e.target === cy) apply(M.addState(draftRef.current, round(e.position)));
      });
      cy.on("dragfree", "node", (e) => {
        if (e.target.id() !== GHOST) apply(M.moveState(draftRef.current, e.target.id(), round(e.target.position())));
      });
      cy.on("tap", "node", (e) => {
        const id: string = e.target.id();
        if (modeRef.current === "move") return setSelection({ kind: "state", name: id });
        if (pendingRef.current === null) {
          pendingRef.current = id;
          e.target.addClass("pending");
          setMessage(`From ${id}: now tap the target state (the same state makes a loop).`);
        } else {
          const from = pendingRef.current;
          pendingRef.current = null;
          cy?.nodes().removeClass("pending");
          setMessage("Tap the state the next transition starts from.");
          askLabel(from, id);
        }
      });
      cy.on("tap", "edge", (e) => {
        const { from, to } = e.target.data();
        if (from !== undefined) setSelection({ kind: "edge", from, to });
      });
      cy.on("tap", (e) => {
        if (e.target === cy) setSelection(null);
      });
      setReady(true);
    });
    return () => {
      cancelled = true;
      cy?.destroy();
      cyRef.current = null;
    };
    // Handlers read refs, so the graph is created once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy || !ready) return;
    cy.batch(() => {
      cy.elements().remove();
      cy.add(elements(draft));
      if (selection?.kind === "state") cy.getElementById(selection.name).select();
      if (selection?.kind === "edge") cy.edges().filter((e) => e.data("from") === selection.from && e.data("to") === selection.to).select();
    });
  }, [draft, selection, ready]);

  const selectedState = selection?.kind === "state" && draft.states.includes(selection.name) ? selection.name : null;

  const exportJson = () => {
    const r = M.toJson(draft);
    if (!r.ok) return setMessage(r.errors[0]);
    const url = URL.createObjectURL(new Blob([JSON.stringify(r.value, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${draft.type}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      const r = M.fromJson(JSON.parse(await file.text()));
      if (!r.ok) return setMessage(`Cannot open ${file.name}: ${r.errors[0]}`);
      if (r.value.alphabet.join() !== draft.alphabet.join()) {
        return setMessage(`Cannot open ${file.name}: its alphabet {${r.value.alphabet.join(", ")}} differs from this exercise's.`);
      }
      apply({ ...r.value, type: draft.type });
    } catch {
      setMessage(`Cannot open ${file.name}: it is not valid JSON.`);
    }
  };

  return (
    <div className="editor">
      <div className="toolbar" role="toolbar" aria-label="Automaton editor">
        <button type="button" onClick={() => apply(M.addState(draft))}>
          + State
        </button>
        <button type="button" aria-pressed={mode === "connect"} onClick={() => setMode(mode === "connect" ? "move" : "connect")}>
          Add transition
        </button>
        <button type="button" onClick={() => (selectedState ? apply(M.setStart(draft, selectedState)) : needState())}>
          Start state
        </button>
        <button
          type="button"
          aria-pressed={!!selectedState && draft.accept.includes(selectedState)}
          onClick={() => (selectedState ? apply(M.toggleAccept(draft, selectedState)) : needState())}
        >
          Final state
        </button>
        <button type="button" className="danger" onClick={clearAll}>
          Clear all
        </button>
        <span className="grow" />
        <label className="button">
          Import JSON
          <input type="file" accept=".json,application/json" hidden onChange={(e) => importJson(e.target.files?.[0])} />
        </label>
        <button type="button" onClick={exportJson}>
          Export JSON
        </button>
      </div>
      <div ref={container} className="canvas" aria-label="Automaton drawing area. Double-click empty space to add a state." />
      <p className="hint" role="status">
        {message || "Double-click empty space to add a state. Drag states to move them. Use the tables below for keyboard editing."}
      </p>
      <TablesEditor draft={draft} apply={apply} />
    </div>
  );
}

/** Keyboard-accessible editing of the same draft. */
function TablesEditor({ draft, apply }: { draft: M.Draft; apply: (r: Applicable) => void }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [symbols, setSymbols] = useState("");
  const src = draft.states.includes(from) ? from : (draft.states[0] ?? "");
  const dst = draft.states.includes(to) ? to : (draft.states[0] ?? "");

  const addTransition = (e: FormEvent) => {
    e.preventDefault();
    const existing = M.edgeLabels(draft).find((x) => x.from === src && x.to === dst)?.label;
    apply(M.setEdgeLabel(draft, src, dst, existing ? `${existing}, ${symbols}` : symbols));
    setSymbols("");
  };

  return (
    <details className="tables">
      <summary>States and transitions as tables</summary>
      <table>
        <caption>States</caption>
        <thead>
          <tr>
            <th>State</th>
            <th>Start</th>
            <th>Accepting</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {draft.states.map((s) => (
            <tr key={s}>
              <td>{s}</td>
              <td>
                <input type="radio" name="start" checked={draft.start === s} onChange={() => apply(M.setStart(draft, s))} aria-label={`${s} is the start state`} />
              </td>
              <td>
                <input type="checkbox" checked={draft.accept.includes(s)} onChange={() => apply(M.toggleAccept(draft, s))} aria-label={`${s} is accepting`} />
              </td>
              <td>
                <button type="button" className="link danger" onClick={() => apply(M.removeState(draft, s))}>
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <table>
        <caption>Transitions</caption>
        <thead>
          <tr>
            <th>From</th>
            <th>Symbols</th>
            <th>To</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {M.edgeLabels(draft).map((e) => (
            <tr key={`${e.from}\u0000${e.to}`}>
              <td>{e.from}</td>
              <td>{e.label}</td>
              <td>{e.to}</td>
              <td>
                <button type="button" className="link danger" onClick={() => apply(M.setEdgeLabel(draft, e.from, e.to, ""))}>
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {draft.states.length > 0 && (
        <div className="row">
          <label>
            From
            <select value={src} onChange={(e) => setFrom(e.target.value)}>
              {draft.states.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Symbols
            <input value={symbols} onChange={(e) => setSymbols(e.target.value)} placeholder="a, b" required />
          </label>
          <label>
            To
            <select value={dst} onChange={(e) => setTo(e.target.value)}>
              {draft.states.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <button type="button" onClick={addTransition}>
            Add transition
          </button>
        </div>
      )}
    </details>
  );
}
