import { Navigate, Route, Routes } from 'react-router-dom'
import ComponentsPreview from './dev/ComponentsPreview'

export default function App() {
  return (
    <div className="app-shell">
      <Routes>
        {/* Step 1: no screens yet – every address shows the components preview,
            so the navbar tabs can be tried. Step 2 replaces this with real screens. */}
        <Route path="/" element={<Navigate to="/home" replace />} />
        <Route path="*" element={<ComponentsPreview />} />
      </Routes>
    </div>
  )
}
