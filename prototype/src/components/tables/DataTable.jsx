import { cx } from '../../utils/cx.js'
import { useLanguage } from '../../hooks/useLanguage.js'
import { t } from '../../utils/language.js'

/**
 * Lightweight table. Columns: { key, header, cell, align, className, headerClassName, width }.
 * The container scrolls; headers stay sticky.
 */
export default function DataTable({
  columns,
  rows,
  rowKey = 'id',
  empty = null,
  dense = false,
  className = '',
  maxHeight,
  onRowClick,
  footer,
}) {
  const language = useLanguage()
  return (
    <div className={cx('overflow-auto', className)} style={maxHeight ? { maxHeight } : undefined}>
      <table className="table-shell">
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                className={cx(
                  col.align === 'right' && 'text-right',
                  col.align === 'center' && 'text-center',
                  col.headerClassName,
                )}
                style={col.width ? { width: col.width } : undefined}
                scope="col"
              >
                {typeof col.header === 'function' ? col.header() : typeof col.header === 'string' ? t(col.header, language) : col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="!border-0 p-0">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr
                key={typeof rowKey === 'function' ? rowKey(row) : row[rowKey] ?? index}
                className={cx(onRowClick && 'cursor-pointer')}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cx(
                      dense && '!py-1.5',
                      col.align === 'right' && 'text-right',
                      col.align === 'center' && 'text-center',
                      col.className,
                    )}
                  >
                    {col.cell ? col.cell(row) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
        {footer ? <tfoot>{footer}</tfoot> : null}
      </table>
    </div>
  )
}
