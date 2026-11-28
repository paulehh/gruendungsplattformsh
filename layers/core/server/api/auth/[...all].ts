/** Better Auth endpoints (sign-in, sign-out, session, password reset). */
export default defineEventHandler((event) => useAuth().handler(toWebRequest(event)))
