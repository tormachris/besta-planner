import { ArrowLeft, Copy, Download, ShoppingBasket } from 'lucide-react'
import { categories, csv, total, type Line } from './bom'
import { finish, ft } from './catalog'
import { copyNumber, exportFile } from './files'

export default function MaterialsList({ lines, back }: { lines: Line[]; back: () => void }) {
  return <main className="materials-list">
    <div>
      <button className="back" onClick={back}><ArrowLeft/>Vissza a tervhez</button>
      <div className="row">
        <h1>Anyaglista</h1>
        <button className="primary" disabled={!lines.length}
          onClick={() => exportFile('besta-anyaglista.csv','text/csv',csv(lines))}><Download/>CSV letöltése</button>
      </div>
      <div className="table-box">
        <table>
          <thead><tr>{['Cikkszám','Megnevezés','Szín','Mennyiség','Egységár','Részösszeg'].map(label =>
            <th key={label} scope="col">{label}</th>)}</tr></thead>
          {Object.entries(categories).map(([id,label]) => {
            const rows = lines.filter(row => row.part.category === id)
            return rows.length ? <tbody key={id}>
              <tr><th colSpan={6} scope="rowgroup">{label}</th></tr>
              {rows.map(({ part, count, total }) => <tr key={part.articleNumber}>
                <td><button title="Cikkszám másolása" onClick={() => copyNumber(part.articleNumber)}>{part.articleNumber}<Copy size={15}/></button></td>
                <td>{part.nameHu} {!part.verified && <small>ellenőrizetlen</small>}</td>
                <td>{finish(part.finish).nameHu}</td><td>{count}</td>
                <td>{ft(part.priceHuf)}</td><td>{ft(total)}</td>
              </tr>)}
            </tbody> : null
          })}
          <tfoot><tr><th colSpan={5}>Összesen</th><td>{ft(total(lines))}</td></tr></tfoot>
        </table>
      </div>
      {!lines.length && <div className="empty"><ShoppingBasket/>Az anyaglista üres.</div>}
    </div>
  </main>
}
