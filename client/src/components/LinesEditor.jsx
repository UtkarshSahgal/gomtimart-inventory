import { emptyLine } from '../utils'

// Edits a list of { skuId, qty } lines. Each SKU can be picked once.

export default function LinesEditor({ skus, lines, onChange, max = 20 }) {
  const update = (i, patch) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  const remove = (i) => onChange(lines.filter((_, j) => j !== i))
  const taken = new Set(lines.map((l) => l.skuId))

  return (
    <div className="lines">
      {lines.map((line, i) => (
        <div className="line" key={i}>
          <label className="field grow">
            <span>Item {i + 1}</span>
            <select value={line.skuId} onChange={(e) => update(i, { skuId: e.target.value })} required>
              <option value="">Choose…</option>
              {skus.map((s) => (
                <option key={s._id} value={s._id} disabled={taken.has(s._id) && s._id !== line.skuId}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </label>
          <label className="field qty">
            <span>Qty</span>
            <input
              type="number"
              min="1"
              step="1"
              value={line.qty}
              onChange={(e) => update(i, { qty: e.target.value === '' ? '' : Number(e.target.value) })}
              required
            />
          </label>
          <button type="button" className="btn ghost" onClick={() => remove(i)} disabled={lines.length === 1} aria-label={`Remove item ${i + 1}`}>
            ✕
          </button>
        </div>
      ))}
      <button type="button" className="btn ghost small" onClick={() => onChange([...lines, emptyLine()])} disabled={lines.length >= max}>
        + Add item
      </button>
    </div>
  )
}
