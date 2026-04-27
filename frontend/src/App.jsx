import { AppRouter } from './routes/AppRouter.jsx'

/** Raster from `public/company-watermark.png` — same URL Vite serves in dev/build. */
const watermarkUrl = `${import.meta.env.BASE_URL}company-watermark.png`

/** Global glass + gradient: `index.css` + `Shell.jsx`. Watermark layer: fixed, behind all UI (see `.app-watermark-layer`). */
export default function App() {
  return (
    <>
      <div
        aria-hidden
        className="app-watermark-layer"
        style={{
          ['--app-watermark-image']: `url('${watermarkUrl}')`,
        }}
      />
      <AppRouter />
    </>
  )
}
