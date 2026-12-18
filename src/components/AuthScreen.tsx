import { useState, type FormEvent } from 'react';
import { Map as MapIcon } from 'lucide-react';
import { loginAccount, registerAccount, type AuthUser } from '../utils/api';

interface AuthScreenProps {
  bootError?: string | null;
  onAuthed: (user: AuthUser) => Promise<void>;
  onRetry?: () => void;
}

type AuthMode = 'login' | 'register';

export function AuthScreen({ bootError, onAuthed, onRetry }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setConfirmPassword('');
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const name = username.trim();
    if (!name || !password) {
      setError('请填写用户名和密码');
      return;
    }
    if (mode === 'register' && password !== confirmPassword) {
      setError('两次输入的密码不一致');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const result =
        mode === 'register'
          ? await registerAccount({
              username: name,
              password,
              displayName: displayName.trim() || undefined,
            })
          : await loginAccount({ username: name, password });
      await onAuthed(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-screen">
      <form className="auth-card" onSubmit={handleSubmit}>
        <div className="auth-brand">
          <div className="brand-logo">
            <MapIcon size={18} />
          </div>
          <div>
            <h1>行迹</h1>
            <p>每人一份独立的旅行足迹</p>
          </div>
        </div>

        <div className="segmented-control" role="tablist" aria-label="登录或注册">
          <button
            type="button"
            className={`seg-btn ${mode === 'login' ? 'active' : ''}`}
            onClick={() => switchMode('login')}
          >
            登录
          </button>
          <button
            type="button"
            className={`seg-btn ${mode === 'register' ? 'active' : ''}`}
            onClick={() => switchMode('register')}
          >
            注册
          </button>
        </div>

        {bootError && (
          <div className="form-error">
            {bootError}
            {onRetry && (
              <button type="button" className="auth-retry" onClick={onRetry}>
                重试
              </button>
            )}
          </div>
        )}

        <label className="form-field">
          <span className="field-label">用户名</span>
          <input
            className="text-input"
            value={username}
            autoComplete="username"
            maxLength={20}
            placeholder="2–20 个字符"
            onChange={(event) => setUsername(event.target.value)}
          />
        </label>

        {mode === 'register' && (
          <label className="form-field">
            <span className="field-label">显示名称（可选）</span>
            <input
              className="text-input"
              value={displayName}
              maxLength={20}
              placeholder="地图上显示的称呼，默认同用户名"
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </label>
        )}

        <label className="form-field">
          <span className="field-label">密码</span>
          <input
            className="text-input"
            type="password"
            value={password}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            maxLength={64}
            placeholder="至少 6 位"
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>

        {mode === 'register' && (
          <label className="form-field">
            <span className="field-label">确认密码</span>
            <input
              className="text-input"
              type="password"
              value={confirmPassword}
              autoComplete="new-password"
              maxLength={64}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
          </label>
        )}

        {error && <div className="form-error">{error}</div>}

        <button className="btn-primary" type="submit" disabled={submitting || Boolean(bootError)}>
          {submitting ? '请稍候...' : mode === 'login' ? '登录' : '注册并进入'}
        </button>
        <p className="auth-footnote">账号只保存在本机，不同人的足迹互不可见。</p>
      </form>
    </div>
  );
}
