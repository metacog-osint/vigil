import { useAuth } from './useAuth'
import { useDemo } from '../contexts/DemoContext'

/**
 * True with an account, or in the demo, which shows the signed-in pages with
 * sample data. The open sections use it to leave out what needs an account.
 */
export function useSignedIn() {
  const { user } = useAuth()
  const { isDemoMode } = useDemo()
  return Boolean(user) || isDemoMode
}

export default useSignedIn
