import { Link } from 'react-router-dom'
export function Brand() {
  return (
    <Link className="brand" to="/" aria-label="KRONOS homepage">
      <img src="/mark.svg" width="34" height="34" alt="" />
      <span>KRONOS</span>
    </Link>
  )
}
