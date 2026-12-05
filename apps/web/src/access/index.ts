import type { Access, FieldAccess, PayloadRequest } from 'payload'

export type Role = 'admin' | 'seller' | 'buyer'

type UserLike = { id: number | string; role?: Role | null } | null | undefined

export const hasRole = (user: UserLike, ...roles: Role[]): boolean =>
  Boolean(user?.role && roles.includes(user.role))

const userOf = (req: PayloadRequest): UserLike => req.user

export const anyone: Access = () => true

export const isAdmin: Access = ({ req }) => hasRole(userOf(req), 'admin')

export const isAdminOrSeller: Access = ({ req }) => hasRole(userOf(req), 'admin', 'seller')

export const isAdminField: FieldAccess = ({ req }) => hasRole(userOf(req), 'admin')

/** Admin: everything. Others: only documents where `field` equals their id. */
export const adminOrOwner =
  (field: string): Access =>
  ({ req }) => {
    const user = userOf(req)
    if (!user) return false
    if (hasRole(user, 'admin')) return true
    return { [field]: { equals: user.id } }
  }
