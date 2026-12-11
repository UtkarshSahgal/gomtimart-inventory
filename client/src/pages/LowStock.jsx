import { useState } from 'react'
import { useCatalog } from '../hooks/useCatalog'
import { useApi } from '../hooks/useApi'
import { Alert, LocationSelect, Loading, PageHead } from '../components/ui'

export default function LowStock() {
  const { locations } = useCatalog()
  const [location, setLocation] = useState('')
  const { data, loading, error } = useApi(`/reports/low-stock${location ? `?location=${location}` : ''}`)
  const locationName = (code) => locations.find((l) => l.code === code)?.name ?? code

  return (
    <section>
      <PageHead
        title="Reorder list"
        hint="Products that are low, or will run out within 7 days at the last 30 days' sales rate. Order this many covers 14 days."
      />
      <div className="filters">
        <LocationSelect locations={locations} value={location} onChange={setLocation} allowAll />
      </div>
      <Alert>{error}</Alert>
      {loading && !data ? (
        <Loading />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Location</th>
                <th className="num">Available</th>
                <th className="num">Reorder at</th>
                <th className="num">Sold (30 d)</th>
                <th className="num">Sold per day</th>
                <th className="num">Days left</th>
                <th className="num">Order this many</th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((r) => (
                <tr key={r._id}>
                  <td>
                    <strong>{r.sku.name}</strong>
                    <small className="muted block">{r.sku.code}</small>
                  </td>
                  <td>{locationName(r.location)}</td>
                  <td className="num">{r.availableQty}</td>
                  <td className="num">{r.reorderLevel}</td>
                  <td className="num">{r.soldLast30Days}</td>
                  <td className="num">{r.burnRate}</td>
                  <td className="num">
                    {r.daysOfCover === null ? '—' : <span className={r.daysOfCover < 3 ? 'text-red' : ''}>{r.daysOfCover}</span>}
                  </td>
                  <td className="num">
                    <strong>{r.suggestedQty}</strong> {r.sku.unit}
                  </td>
                </tr>
              ))}
              {data?.items.length === 0 && (
                <tr>
                  <td colSpan={8} className="muted center">
                    Nothing needs reordering.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
