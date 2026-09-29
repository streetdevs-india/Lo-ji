'use client'

import { useEffect, useRef } from 'react'
import { Html5Qrcode } from 'html5-qrcode'

/**
 * Back-camera QR scanner for outlet redeem.
 * Scanned text is the customer QR payload / qrToken — same as paste box.
 */
export function CouponScanner({
  onScan,
  onError,
}: {
  onScan: (text: string) => void
  onError?: (message: string) => void
}) {
  const started = useRef(false)
  const onScanRef = useRef(onScan)
  const onErrorRef = useRef(onError)
  onScanRef.current = onScan
  onErrorRef.current = onError

  useEffect(() => {
    const elId = 'qr-reader'
    const scanner = new Html5Qrcode(elId)
    let done = false
    let cancelled = false

    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        async (text) => {
          if (done || cancelled) return
          done = true
          try {
            await scanner.stop()
          } catch {
            /* ignore */
          }
          started.current = false
          onScanRef.current(text.trim())
        },
        () => {
          /* frame miss — ignore */
        },
      )
      .then(() => {
        if (!cancelled) started.current = true
      })
      .catch((err) => {
        const msg =
          err instanceof Error
            ? err.message
            : 'Camera unavailable — paste QR token below'
        onErrorRef.current?.(msg)
      })

    return () => {
      cancelled = true
      if (started.current) {
        scanner.stop().catch(() => {})
        started.current = false
      }
    }
  }, [])

  return (
    <div
      id="qr-reader"
      className="overflow-hidden rounded-2xl bg-[#090c0f] [&_video]:rounded-2xl"
    />
  )
}
