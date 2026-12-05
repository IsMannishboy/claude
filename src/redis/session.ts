import session from 'express-session';
import RedisStore from 'connect-redis';
import Redis from 'ioredis';

export function sessionMiddleware() {
  const client = new Redis(process.env.REDIS_URL!);
  return session({
    store: new RedisStore({ client, prefix: 'sess:' }),
    secret: process.env.SESSION_SECRET!,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.PUBLIC_URL?.startsWith('https') ?? false,
      maxAge: 1000 * 60 * 60 * 24 * 7,
    },
  });
}
