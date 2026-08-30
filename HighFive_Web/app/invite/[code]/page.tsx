import HighFive_Companion from "../../HighFive_Companion"

export default async function InvitePage({params}: {params: Promise<{code: string}>}) {
  const {code} = await params
  return <HighFive_Companion inviteCode={code.trim().toUpperCase()} />
}
