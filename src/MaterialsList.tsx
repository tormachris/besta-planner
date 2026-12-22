import { ArrowLeft, Copy, Download, ShoppingBasket } from 'lucide-react'
import { categories, colorOf, csv, groups, hasPrice, totals, type Line } from './bom'
import { stockLabel } from './products'
import { ft } from './catalog'
import { copyNumber, exportFile } from './files'

export default function MaterialsList({ lines, back }: { lines: Line[]; back: () => void }) {
  return <main className="materials-list">
    <div>
      <button className="back" onClick={back}><ArrowLeft/>Vissza a tervhez</button>
      <div className="row">
        <h1>Anyaglista</h1>
        <button className="primary" disabled={!lines.length}
          onClick={() => exportFile('szobarista-anyaglista.csv','text/csv',csv(lines))}><Download/>CSV letöltése</button>
      </div>
      {groups(lines).map(({store,rows:storeRows})=><section key={store} className="store-list">
      <div className="row"><h2>{store}</h2><small>Árak és készlet · {[...new Set(storeRows.map(l=>l.part.priceDate))].join(', ')}</small></div>
      <div className="table-box">
        <table>
          <thead><tr>{['Cikkszám','Megnevezés','Szín','Mennyiség','Egységár','Részösszeg'].map(label =>
            <th key={label} scope="col">{label}</th>)}</tr></thead>
          {Object.entries(categories).map(([id,label]) => {
            const rows = storeRows.filter(row => row.part.category === id)
            return rows.length ? <tbody key={id}>
              <tr><th colSpan={6} scope="rowgroup">{label}</th></tr>
              {rows.map(({ part, count, total }) => <tr key={part.articleNumber}>
                <td><button title="Cikkszám másolása" onClick={() => copyNumber(part.articleNumber)}>{part.articleNumber}<Copy size={15}/></button></td>
                <td>{part.source?<a href={part.source} target="_blank" rel="noopener noreferrer">{part.nameHu}</a>:part.nameHu}
                  {!part.available && <small className={part.stockUnknown?'stock-unknown':undefined}>{stockLabel(part)}{!part.listed && hasPrice(part) && ' · Utolsó ellenőrzött ár'}</small>}</td>
                <td>{colorOf(part)}</td><td>{count}</td>
                <td>{hasPrice(part) ? ft(part.priceHuf) : '–'}</td><td>{hasPrice(part) ? ft(total) : '–'}</td>
              </tr>)}
            </tbody> : null
          })}
          <tfoot>{totals(storeRows).map(([label, amount]) =>
            <tr key={label}><th colSpan={5}>{label}</th><td>{ft(amount)}</td></tr>)}</tfoot>
        </table>
      </div>
      </section>)}
      {!!lines.length && totals(lines,true).map(([label, amount]) =>
        <h2 className="grand-total" key={label}>{label} {ft(amount)}</h2>)}
      {!lines.length && <div className="empty"><ShoppingBasket/>Az anyaglista üres.</div>}
    </div>
  </main>
}
