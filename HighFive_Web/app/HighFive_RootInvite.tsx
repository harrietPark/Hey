"use client"

import {FormEvent, useState} from "react"
import {useRouter} from "next/navigation"

export default function HighFive_RootInvite() {
  const router = useRouter()
  const [code, setCode] = useState("")

  const openInvite = (event: FormEvent) => {
    event.preventDefault()
    const normalized = code.trim().toUpperCase()
    if (/^[A-Z0-9]{4,12}$/.test(normalized)) router.push(`/invite/${normalized}`)
  }

  return (
    <main className="hey-root">
      <div className="hey-ambient hey-ambient-one" />
      <div className="hey-ambient hey-ambient-two" />
      <section className="hey-root-copy">
        <h1>Hey :)</h1>
        <p>Say it without saying it.</p>
        <div className="hey-root-orbit" aria-hidden="true"><i /><i /><i /></div>
      </section>
      <form className="hey-code-entry" onSubmit={openInvite}>
        <label htmlFor="invite-code">Have an invite?</label>
        <p id="invite-code-help">Enter a friend&apos;s code to say hey.</p>
        <div><input id="invite-code" value={code} onChange={(event) => setCode(event.target.value)} maxLength={12} placeholder="Enter invite code" autoCapitalize="characters" aria-describedby="invite-code-help" /><button type="submit" disabled={!/^[A-Za-z0-9]{4,12}$/.test(code.trim())}>Go</button></div>
      </form>
    </main>
  )
}
