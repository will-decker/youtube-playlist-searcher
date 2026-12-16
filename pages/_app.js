import { Analytics } from '@vercel/analytics/next'
import { fontVariables } from '@/lib/fonts'
import '@/styles/globals.css'

export default function App({ Component, pageProps }) {
  return (
    <>
      <div className={`${fontVariables} font-sans`}>
        <Component {...pageProps} />
      </div>
      <Analytics />
    </>
  )
}
