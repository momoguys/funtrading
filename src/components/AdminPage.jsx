import { useState, useEffect } from 'react';
const API_URL = process.env.API_URL || '';
const COLORS = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9'];
function formatNumber(num) {
  if (!num) return '0';
  return Number(num).toLocaleString();
}
function formatDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}
function Toast({ message, type, onClose }) {
 return (<div style={{
 position: 'fixed',
 top: 20,
 right: 20,
 padding: '12px 20px',
 borderRadius: '8px',
 color: '#fff',
 fontWeight: 500,
 zIndex: 9999,
 boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
 backgroundColor: type === 'success' ? '#10B981' : type === 'error' ? '#EF4444' : '#3B82F6',
 animation: 'slideIn 0.3s ease-out',
 }}>
 {message}
 <button onClick={onClose} style={{
 background: 'none',
 border: 'none',
 color: '#fff',
 marginLeft: '12px',
 cursor: 'pointer',
 fontSize: '14px',
 }}>×</button>
 <style>{`
 @keyframes slideIn {
 from { transform: translateX(100%); opacity: 0; }
 to { transform: translateX(0); opacity: 1; }
 }
 `}</style>
 </div>);
}
function Modal({ isOpen, onClose, title, children, size = 'md' }) {
 if (!isOpen)
 return null;
 const sizes = {
 sm: 'max-width: 400px',
 md: 'max-width: 600px',
 lg: 'max-width: 800px',
 };
 return (<div style={{
 position: 'fixed',
 inset: 0,
 background: 'rgba(0,0,0,0.5)',
 display: 'flex',
 alignItems: 'center',
 justifyContent: 'center',
 zIndex: 1000,
 padding: '20px',
 }} onClick={onClose}>
 <div style={{
 background: '#fff',
 borderRadius: '12px',
 width: '100%',
 maxHeight: '90vh',
 overflowY: 'auto',
 boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
 animation: 'modalIn 0.2s ease-out',
 ...sizes[size],
 }} onClick={e => e.stopPropagation()}>
 <div style={{
 padding: '20px',
 borderBottom: '1px solid #eee',
 display: 'flex',
 alignItems: 'center',
 justifyContent: 'space-between',
 }}>
 <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: '#1f2937' }}>{title}</h3>
 <button onClick={onClose} style={{
 background: 'none',
 border: 'none',
 fontSize: '20px',
 color: '#9ca3af',
 cursor: 'pointer',
 padding: '4px',
 }}>×</button>
 </div>
 <div style={{ padding: '20px' }}>
 {children}
 </div>
 </div>
 <style>{`
 @keyframes modalIn {
 from { transform: scale(0.95); opacity: 0; }
 to { transform: scale(1); opacity: 1; }
 }
 `}</style>
 </div>);
}
function FormField({ label, name, type = 'text', value, onChange, error, required = false, placeholder, multiline = false }) {
 return (<div style={{ marginBottom: '16px' }}>
 <label style={{
 display: 'block',
 marginBottom: '6px',
 fontWeight: 500,
 color: '#374151',
 fontSize: '14px',
 }}>
 {label} {required && <span style={{ color: '#ef4444' }}>*</span>}
 </label>
 {multiline ? (<textarea name={name} value={value} onChange={onChange} placeholder={placeholder} style={{
 width: '100%',
 padding: '10px 12px',
 border: '1px solid #d1d5db',
 borderRadius: '6px',
 fontSize: '14px',
 minHeight: '80px',
 resize: 'vertical',
 outline: 'none',
 transition: 'border-color 0.2s',
 ...(error && { borderColor: '#ef4444' }),
 }} onFocus={e => e.target.style.borderColor = '#3b82f6'} onBlur={e => e.target.style.borderColor = error ? '#ef4444' : '#d1d5db'}/>) : (<input type={type} name={name} value={value} onChange={onChange} placeholder={placeholder} required={required} style={{
 width: '100%',
 padding: '10px 12px',
 border: '1px solid #d1d5db',
 borderRadius: '6px',
 fontSize: '14px',
 outline: 'none',
 transition: 'border-color 0.2s',
 ...(error && { borderColor: '#ef4444' }),
 }} onFocus={e => e.target.style.borderColor = '#3b82f6'} onBlur={e => e.target.style.borderColor = error ? '#ef4444' : '#d1d5db'}/>)}
 {error && (<div style={{ color: '#ef4444', fontSize: '12px', marginTop: '4px' }}>{error}</div>)}
 </div>);
}
function ToggleSwitch({ checked, onChange, label }) {
 return (<label style={{
 display: 'inline-flex',
 alignItems: 'center',
 gap: '8px',
 cursor: 'pointer',
 }}>
 <div style={{
 width: '44px',
 height: '24px',
 background: checked ? '#3b82f6' : '#d1d5db',
 borderRadius: '12px',
 position: 'relative',
 transition: 'background 0.2s',
 }} onClick={() => onChange(!checked)}>
 <div style={{
 width: '20px',
 height: '20px',
 background: '#fff',
 borderRadius: '50%',
 position: 'absolute',
 top: '2px',
 left: checked ? '22px' : '2px',
 transition: 'left 0.2s',
 boxShadow: '0 2px 4px rgba(0,0,0,0.15)',
 }}/>
 </div>
 <span style={{ fontSize: '14px', color: '#374151' }}>{label}</span>
 </label>);
}
function ActionButton({ onClick, children, variant = 'primary', size = 'md', danger = false }) {
 const styles = {
 primary: { background: '#3b82f6', color: '#fff', hover: '#2563eb' },
 secondary: { background: '#e5e7eb', color: '#374151', hover: '#d1d5db' },
 danger: { background: '#ef4444', color: '#fff', hover: '#dc2626' },
 };
 const style = danger ? styles.danger : styles[variant];
 const sizeStyles = {
 sm: { padding: '6px 12px', fontSize: '12px' },
 md: { padding: '8px 16px', fontSize: '14px' },
 lg: { padding: '10px 20px', fontSize: '14px' },
 };
 return (<button onClick={onClick} style={{
 ...style,
 ...sizeStyles[size],
 border: 'none',
 borderRadius: '6px',
 fontWeight: 500,
 cursor: 'pointer',
 transition: 'background 0.2s',
 }} onMouseEnter={e => e.target.style.background = style.hover} onMouseLeave={e => e.target.style.background = style.background}>
 {children}
 </button>);
}
function DashboardPanel({ stats }) {
 const cards = [
 { label: 'Users', value: formatNumber(stats.users), color: '#3b82f6' },
 { label: 'Items', value: formatNumber(stats.items), color: '#10b981' },
 { label: 'Reviews', value: formatNumber(stats.reviews), color: '#f59e0b' },
 { label: 'Active Items', value: formatNumber(stats.activeItems), color: '#8b5cf6' },
 { label: 'Sold Items', value: formatNumber(stats.soldItems), color: '#ec4899' },
 { label: 'Favorites', value: formatNumber(stats.favorites), color: '#ef4444' },
 ];
 return (<div>
 <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '20px', color: '#1f2937' }}>Dashboard</h2>
 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px' }}>
 {cards.map(card => (<div key={card.label} style={{
 background: '#fff',
 padding: '20px',
 borderRadius: '12px',
 boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
 borderLeft: `4px solid ${card.color}`,
 }}>
 <div style={{ fontSize: '13px', color: '#6b7280', marginBottom: '8px' }}>{card.label}</div>
 <div style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>{card.value}</div>
 </div>))}
 </div>
 <div style={{ marginTop: '20px', background: '#fff', padding: '20px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
 <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px', color: '#374151' }}>Today's Stats</h3>
 <div style={{ display: 'flex', gap: '40px', flexWrap: 'wrap' }}>
 <div>
 <div style={{ fontSize: '13px', color: '#6b7280', marginBottom: '4px' }}>Views</div>
 <div style={{ fontSize: '20px', fontWeight: 600, color: '#3b82f6' }}>{formatNumber(stats.todayViews)}</div>
 </div>
 <div>
 <div style={{ fontSize: '13px', color: '#6b7280', marginBottom: '4px' }}>Posts</div>
 <div style={{ fontSize: '20px', fontWeight: 600, color: '#10b981' }}>{formatNumber(stats.todayPosts)}</div>
 </div>
 </div>
 </div>
 </div>);
}
function UsersPanel({ onToast }) {
 const [users, setUsers] = useState([]);
 const [total, setTotal] = useState(0);
 const [page, setPage] = useState(1);
 const [search, setSearch] = useState('');
 const [bannedFilter, setBannedFilter] = useState('all');
 const [selectedUser, setSelectedUser] = useState(null);
 const [showEditModal, setShowEditModal] = useState(false);
 const [showCreateModal, setShowCreateModal] = useState(false);
 const [editForm, setEditForm] = useState({});
 const [createForm, setCreateForm] = useState({});
 const [formErrors, setFormErrors] = useState({});
 useEffect(() => {
 loadUsers();
 }, [page, search, bannedFilter]);
 const loadUsers = async () => {
 try {
 const bannedParam = bannedFilter === 'all' ? '' : bannedFilter === 'banned';
 const res = await fetch(`${API_URL}/api/admin/users?page=${page}&search=${encodeURIComponent(search)}&banned=${bannedParam}`);
 const data = await res.json();
 setUsers(data.users || []);
 setTotal(data.total || 0);
 }
 catch (e) {
 onToast('Failed to load users', 'error');
 }
 };
 const validateEmail = (email) => {
 return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
 };
 const validateForm = (form) => {
 const errors = {};
 if (!form.username)
 errors.username = 'Username is required';
 if (!form.email)
 errors.email = 'Email is required';
 else if (!validateEmail(form.email))
 errors.email = 'Invalid email format';
 return errors;
 };
 const openEditModal = (user) => {
 setSelectedUser(user);
 setEditForm({
 username: user.username,
 email: user.email,
 region: user.region || '',
 bio: user.bio || '',
 fb: user.fb || '',
 line: user.line || '',
 ig: user.ig || '',
 tg: user.tg || '',
 color: user.color,
 verified: user.verified,
 banned: user.banned,
 });
 setFormErrors({});
 setShowEditModal(true);
 };
 const handleEditSubmit = async (e) => {
 e.preventDefault();
 const errors = validateForm(editForm);
 if (Object.keys(errors).length > 0) {
 setFormErrors(errors);
 return;
 }
 try {
 await fetch(`${API_URL}/api/admin/users/${selectedUser.id}`, {
 method: 'PUT',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify(editForm),
 });
 setShowEditModal(false);
 loadUsers();
 onToast('User updated successfully', 'success');
 }
 catch (e) {
 onToast('Failed to update user', 'error');
 }
 };
 const handleCreateSubmit = async (e) => {
 e.preventDefault();
 const errors = validateForm(createForm);
 if (Object.keys(errors).length > 0) {
 setFormErrors(errors);
 return;
 }
 try {
 await fetch(`${API_URL}/api/admin/users`, {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify(createForm),
 });
 setShowCreateModal(false);
 setCreateForm({});
 loadUsers();
 onToast('User created successfully', 'success');
 }
 catch (e) {
 onToast('Failed to create user', 'error');
 }
 };
 const handleBan = async (userId, banned) => {
 try {
 await fetch(`${API_URL}/api/admin/users/${userId}/ban`, {
 method: 'PATCH',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ banned }),
 });
 loadUsers();
 onToast(banned ? 'User banned' : 'User unbanned', 'success');
 }
 catch (e) {
 onToast('Failed to update ban status', 'error');
 }
 };
 const handleDelete = async (userId) => {
 if (!confirm('Are you sure you want to delete this user?'))
 return;
 try {
 await fetch(`${API_URL}/api/admin/users/${userId}`, { method: 'DELETE' });
 loadUsers();
 onToast('User deleted', 'success');
 }
 catch (e) {
 onToast('Failed to delete user', 'error');
 }
 };
 const handleFieldChange = (e, formState, setFormState) => {
 const { name, value, type, checked } = e.target;
 setFormState(prev => ({
 ...prev,
 [name]: type === 'checkbox' ? checked : value,
 }));
 };
 return (<div>
 <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
 <div>
 <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '8px', color: '#1f2937' }}>Users</h2>
 <div style={{ fontSize: '13px', color: '#6b7280' }}>{formatNumber(total)} total users</div>
 </div>
 <ActionButton onClick={() => setShowCreateModal(true)} variant="primary" size="md">
 + Add User
 </ActionButton>
 </div>
 <div style={{ background: '#fff', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.06)', overflow: 'hidden' }}>
 <div style={{ padding: '16px', borderBottom: '1px solid #eee', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
 <input type="text" placeholder="Search by username, email, or UID..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} style={{
 flex: '1',
 minWidth: '200px',
 padding: '10px 12px',
 border: '1px solid #d1d5db',
 borderRadius: '6px',
 fontSize: '14px',
 }}/>
 <select value={bannedFilter} onChange={e => { setBannedFilter(e.target.value); setPage(1); }} style={{
 padding: '10px 12px',
 border: '1px solid #d1d5db',
 borderRadius: '6px',
 fontSize: '14px',
 backgroundColor: '#fff',
 cursor: 'pointer',
 }}>
 <option value="all">All Users</option>
 <option value="active">Active</option>
 <option value="banned">Banned</option>
 </select>
 </div>
 <table style={{ width: '100%', borderCollapse: 'collapse' }}>
 <thead>
 <tr style={{ background: '#f9fafb' }}>
 <th style={{ padding: '12px', textAlign: 'left', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>User</th>
 <th style={{ padding: '12px', textAlign: 'left', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Email</th>
 <th style={{ padding: '12px', textAlign: 'left', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Region</th>
 <th style={{ padding: '12px', textAlign: 'center', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Items</th>
 <th style={{ padding: '12px', textAlign: 'center', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Verified</th>
 <th style={{ padding: '12px', textAlign: 'center', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Banned</th>
 <th style={{ padding: '12px', textAlign: 'center', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Created</th>
 <th style={{ padding: '12px', textAlign: 'right', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Actions</th>
 </tr>
 </thead>
 <tbody>
 {users.map(user => (<tr key={user.id} style={{ borderBottom: '1px solid #f3f4f6' }} onMouseEnter={e => e.currentTarget.style.background = '#f9fafb'} onMouseLeave={e => e.currentTarget.style.background = '#fff'}>
 <td style={{ padding: '12px' }}>
 <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
 <div style={{
 width: '36px',
 height: '36px',
 borderRadius: '50%',
 background: COLORS[user.id % COLORS.length],
 display: 'flex',
 alignItems: 'center',
 justifyContent: 'center',
 color: '#fff',
 fontWeight: 600,
 fontSize: '14px',
 }}>
 {user.username.charAt(0).toUpperCase()}
 </div>
 <div>
 <div style={{ fontWeight: 500, color: '#1f2937' }}>{user.username}</div>
 <div style={{ fontSize: '12px', color: '#6b7280' }}>UID: {user.uid}</div>
 </div>
 </div>
 </td>
 <td style={{ padding: '12px' }}>
 <div style={{ fontSize: '14px', color: '#374151' }}>{user.email}</div>
 </td>
 <td style={{ padding: '12px' }}>
 <div style={{ fontSize: '14px', color: '#6b7280' }}>{user.region || '-'}</div>
 </td>
 <td style={{ padding: '12px', textAlign: 'center' }}>
 <div style={{ fontSize: '14px', fontWeight: 500, color: '#374151' }}>{user.itemCount}</div>
 </td>
 <td style={{ padding: '12px', textAlign: 'center' }}>
 <div style={{
 width: '20px',
 height: '20px',
 borderRadius: '50%',
 background: user.verified ? '#10b981' : '#d1d5db',
 display: 'inline-flex',
 alignItems: 'center',
 justifyContent: 'center',
 }}>
 {user.verified && (<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3">
 <path d="M5 13l4 4L19 7"/>
 </svg>)}
 </div>
 </td>
 <td style={{ padding: '12px', textAlign: 'center' }}>
 <ToggleSwitch checked={user.banned} onChange={checked => handleBan(user.id, checked)} label="" />
 </td>
 <td style={{ padding: '12px', textAlign: 'center' }}>
 <div style={{ fontSize: '13px', color: '#6b7280' }}>{formatDate(user.createdAt)}</div>
 </td>
 <td style={{ padding: '12px', textAlign: 'right' }}>
 <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
 <button onClick={() => openEditModal(user)} style={{
 padding: '6px 10px',
 background: '#e5e7eb',
 border: 'none',
 borderRadius: '4px',
 fontSize: '12px',
 color: '#374151',
 cursor: 'pointer',
 transition: 'background 0.2s',
 }} onMouseEnter={e => e.target.style.background = '#d1d5db'}>Edit</button>
 <button onClick={() => handleDelete(user.id)} style={{
 padding: '6px 10px',
 background: '#fee2e2',
 border: 'none',
 borderRadius: '4px',
 fontSize: '12px',
 color: '#dc2626',
 cursor: 'pointer',
 transition: 'background 0.2s',
 }} onMouseEnter={e => e.target.style.background = '#fecaca'}>Delete</button>
 </div>
 </td>
 </tr>))}
 </tbody>
 </table>
 {users.length === 0 && (<div style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>
 No users found
 </div>)}
 </div>
 <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'center', gap: '8px' }}>
 {Array.from({ length: Math.ceil(total / 20) }, (_, i) => i + 1).map(p => (<button key={p} onClick={() => setPage(p)} style={{
 padding: '8px 12px',
 border: p === page ? '1px solid #3b82f6' : '1px solid #d1d5db',
 background: p === page ? '#3b82f6' : '#fff',
 color: p === page ? '#fff' : '#374151',
 borderRadius: '4px',
 cursor: 'pointer',
 }}>
 {p}
 </button>))}
 </div>
 <Modal isOpen={showEditModal} onClose={() => setShowEditModal(false)} title={`Edit User: ${selectedUser?.username}`} size="lg">
 <form onSubmit={handleEditSubmit}>
 <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
 <FormField label="Username" name="username" value={editForm.username || ''} onChange={e => handleFieldChange(e, editForm, setEditForm)} error={formErrors.username} required/>
 <FormField label="Email" name="email" value={editForm.email || ''} onChange={e => handleFieldChange(e, editForm, setEditForm)} error={formErrors.email} required/>
 <FormField label="Region" name="region" value={editForm.region || ''} onChange={e => handleFieldChange(e, editForm, setEditForm)}/>
 <FormField label="Color" name="color" type="color" value={editForm.color || '#FF6B6B'} onChange={e => handleFieldChange(e, editForm, setEditForm)}/>
 </div>
 <FormField label="Bio" name="bio" value={editForm.bio || ''} onChange={e => handleFieldChange(e, editForm, setEditForm)} multiline/>
 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
 <FormField label="Facebook" name="fb" placeholder="https://..." value={editForm.fb || ''} onChange={e => handleFieldChange(e, editForm, setEditForm)}/>
 <FormField label="Line" name="line" placeholder="Line ID" value={editForm.line || ''} onChange={e => handleFieldChange(e, editForm, setEditForm)}/>
 <FormField label="Instagram" name="ig" placeholder="@username" value={editForm.ig || ''} onChange={e => handleFieldChange(e, editForm, setEditForm)}/>
 <FormField label="Telegram" name="tg" placeholder="@username" value={editForm.tg || ''} onChange={e => handleFieldChange(e, editForm, setEditForm)}/>
 </div>
 <div style={{ display: 'flex', gap: '20px', marginBottom: '20px' }}>
 <ToggleSwitch checked={editForm.verified || false} onChange={checked => setEditForm(prev => ({ ...prev, verified: checked }))} label="Verified" />
 <ToggleSwitch checked={editForm.banned || false} onChange={checked => setEditForm(prev => ({ ...prev, banned: checked }))} label="Banned" />
 </div>
 <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
 <button type="button" onClick={() => setShowEditModal(false)} style={{
 padding: '10px 16px',
 border: '1px solid #d1d5db',
 background: '#fff',
 borderRadius: '6px',
 fontSize: '14px',
 cursor: 'pointer',
 }}>Cancel</button>
 <button type="submit" style={{
 padding: '10px 16px',
 border: 'none',
 background: '#3b82f6',
 color: '#fff',
 borderRadius: '6px',
 fontSize: '14px',
 cursor: 'pointer',
 }}>Save Changes</button>
 </div>
 </form>
 </Modal>
 <Modal isOpen={showCreateModal} onClose={() => setShowCreateModal(false)} title="Create New User" size="lg">
 <form onSubmit={handleCreateSubmit}>
 <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
 <FormField label="Username" name="username" value={createForm.username || ''} onChange={e => handleFieldChange(e, createForm, setCreateForm)} error={formErrors.username} required/>
 <FormField label="Email" name="email" value={createForm.email || ''} onChange={e => handleFieldChange(e, createForm, setCreateForm)} error={formErrors.email} required/>
 <FormField label="Region" name="region" value={createForm.region || ''} onChange={e => handleFieldChange(e, createForm, setCreateForm)}/>
 <FormField label="Color" name="color" type="color" value={createForm.color || '#FF6B6B'} onChange={e => handleFieldChange(e, createForm, setCreateForm)}/>
 </div>
 <FormField label="Bio" name="bio" value={createForm.bio || ''} onChange={e => handleFieldChange(e, createForm, setCreateForm)} multiline/>
 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
 <FormField label="Facebook" name="fb" placeholder="https://..." value={createForm.fb || ''} onChange={e => handleFieldChange(e, createForm, setCreateForm)}/>
 <FormField label="Line" name="line" placeholder="Line ID" value={createForm.line || ''} onChange={e => handleFieldChange(e, createForm, setCreateForm)}/>
 <FormField label="Instagram" name="ig" placeholder="@username" value={createForm.ig || ''} onChange={e => handleFieldChange(e, createForm, setCreateForm)}/>
 <FormField label="Telegram" name="tg" placeholder="@username" value={createForm.tg || ''} onChange={e => handleFieldChange(e, createForm, setCreateForm)}/>
 </div>
 <div style={{ display: 'flex', gap: '20px', marginBottom: '20px' }}>
 <ToggleSwitch checked={createForm.verified || false} onChange={checked => setCreateForm(prev => ({ ...prev, verified: checked }))} label="Verified" />
 <ToggleSwitch checked={createForm.banned || false} onChange={checked => setCreateForm(prev => ({ ...prev, banned: checked }))} label="Banned" />
 </div>
 <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
 <button type="button" onClick={() => setShowCreateModal(false)} style={{
 padding: '10px 16px',
 border: '1px solid #d1d5db',
 background: '#fff',
 borderRadius: '6px',
 fontSize: '14px',
 cursor: 'pointer',
 }}>Cancel</button>
 <button type="submit" style={{
 padding: '10px 16px',
 border: 'none',
 background: '#3b82f6',
 color: '#fff',
 borderRadius: '6px',
 fontSize: '14px',
 cursor: 'pointer',
 }}>Create User</button>
 </div>
 </form>
 </Modal>
 </div>);
}
function AdminsPanel({ adminRole, onToast }) {
 const [admins, setAdmins] = useState([]);
 const [selectedAdmin, setSelectedAdmin] = useState(null);
 const [showEditModal, setShowEditModal] = useState(false);
 const [showCreateModal, setShowCreateModal] = useState(false);
 const [editForm, setEditForm] = useState({});
 const [createForm, setCreateForm] = useState({});
 const [formErrors, setFormErrors] = useState({});
 useEffect(() => {
 loadAdmins();
 }, []);
 const loadAdmins = async () => {
 try {
 const res = await fetch(`${API_URL}/api/admin/admins`);
 const data = await res.json();
 setAdmins(data.admins || []);
 }
 catch (e) {
 onToast('Failed to load admins', 'error');
 }
 };
 const validateEmail = (email) => {
 return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
 };
 const validateAdminForm = (form, isCreate = false) => {
 const errors = {};
 if (!form.email)
 errors.email = 'Email is required';
 else if (!validateEmail(form.email))
 errors.email = 'Invalid email format';
 if (isCreate && !form.password)
 errors.password = 'Password is required';
 if (isCreate && form.password && form.password.length < 6)
 errors.password = 'Password must be at least 6 characters';
 return errors;
 };
 const openEditModal = (admin) => {
 setSelectedAdmin(admin);
 setEditForm({
 email: admin.email,
 role: admin.role,
 });
 setFormErrors({});
 setShowEditModal(true);
 };
 const handleEditSubmit = async (e) => {
 e.preventDefault();
 const errors = validateAdminForm(editForm);
 if (Object.keys(errors).length > 0) {
 setFormErrors(errors);
 return;
 }
 try {
 await fetch(`${API_URL}/api/admin/admins/${selectedAdmin.id}`, {
 method: 'PUT',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify(editForm),
 });
 setShowEditModal(false);
 loadAdmins();
 onToast('Admin updated successfully', 'success');
 }
 catch (e) {
 onToast('Failed to update admin', 'error');
 }
 };
 const handleCreateSubmit = async (e) => {
 e.preventDefault();
 const errors = validateAdminForm(createForm, true);
 if (Object.keys(errors).length > 0) {
 setFormErrors(errors);
 return;
 }
 try {
 await fetch(`${API_URL}/api/admin/admins`, {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify(createForm),
 });
 setShowCreateModal(false);
 setCreateForm({});
 loadAdmins();
 onToast('Admin created successfully', 'success');
 }
 catch (e) {
 onToast('Failed to create admin', 'error');
 }
 };
 const handleDelete = async (adminId) => {
 if (!confirm('Are you sure you want to delete this admin?'))
 return;
 try {
 await fetch(`${API_URL}/api/admin/admins/${adminId}`, { method: 'DELETE' });
 loadAdmins();
 onToast('Admin deleted', 'success');
 }
 catch (e) {
 onToast('Failed to delete admin', 'error');
 }
 };
 const handleFieldChange = (e, formState, setFormState) => {
 const { name, value, type, checked } = e.target;
 setFormState(prev => ({
 ...prev,
 [name]: type === 'checkbox' ? checked : value,
 }));
 };
 if (adminRole !== 'super_admin') {
 return (<div style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>
 Access denied. Only super admins can manage admin accounts.
 </div>);
 }
 return (<div>
 <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
 <div>
 <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '8px', color: '#1f2937' }}>Admin Accounts</h2>
 <div style={{ fontSize: '13px', color: '#6b7280' }}>{admins.length} total admins</div>
 </div>
 <ActionButton onClick={() => setShowCreateModal(true)} variant="primary" size="md">
 + Add Admin
 </ActionButton>
 </div>
 <div style={{ background: '#fff', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.06)', overflow: 'hidden' }}>
 <table style={{ width: '100%', borderCollapse: 'collapse' }}>
 <thead>
 <tr style={{ background: '#f9fafb' }}>
 <th style={{ padding: '12px', textAlign: 'left', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Email</th>
 <th style={{ padding: '12px', textAlign: 'center', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Role</th>
 <th style={{ padding: '12px', textAlign: 'left', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Created At</th>
 <th style={{ padding: '12px', textAlign: 'left', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Last Login</th>
 <th style={{ padding: '12px', textAlign: 'right', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Actions</th>
 </tr>
 </thead>
 <tbody>
 {admins.map(admin => (<tr key={admin.id} style={{ borderBottom: '1px solid #f3f4f6' }} onMouseEnter={e => e.currentTarget.style.background = '#f9fafb'} onMouseLeave={e => e.currentTarget.style.background = '#fff'}>
 <td style={{ padding: '12px' }}>
 <div style={{ fontSize: '14px', fontWeight: 500, color: '#1f2937' }}>{admin.email}</div>
 </td>
 <td style={{ padding: '12px', textAlign: 'center' }}>
 <span style={{
 padding: '4px 10px',
 borderRadius: '20px',
 fontSize: '12px',
 fontWeight: 500,
 background: admin.role === 'super_admin' ? '#fee2e2' : '#dbeafe',
 color: admin.role === 'super_admin' ? '#dc2626' : '#1d4ed8',
 }}>
 {admin.role === 'super_admin' ? 'Super Admin' : 'Admin'}
 </span>
 </td>
 <td style={{ padding: '12px' }}>
 <div style={{ fontSize: '13px', color: '#6b7280' }}>{formatDate(admin.createdAt)}</div>
 </td>
 <td style={{ padding: '12px' }}>
 <div style={{ fontSize: '13px', color: '#6b7280' }}>{admin.lastLoginAt ? formatDate(admin.lastLoginAt) : 'Never'}</div>
 </td>
 <td style={{ padding: '12px', textAlign: 'right' }}>
 <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
 <button onClick={() => openEditModal(admin)} style={{
 padding: '6px 10px',
 background: '#e5e7eb',
 border: 'none',
 borderRadius: '4px',
 fontSize: '12px',
 color: '#374151',
 cursor: 'pointer',
 transition: 'background 0.2s',
 }} onMouseEnter={e => e.target.style.background = '#d1d5db'}>Edit</button>
 {admin.role !== 'super_admin' && (<button onClick={() => handleDelete(admin.id)} style={{
 padding: '6px 10px',
 background: '#fee2e2',
 border: 'none',
 borderRadius: '4px',
 fontSize: '12px',
 color: '#dc2626',
 cursor: 'pointer',
 transition: 'background 0.2s',
 }} onMouseEnter={e => e.target.style.background = '#fecaca'}>Delete</button>)}
 </div>
 </td>
 </tr>))}
 </tbody>
 </table>
 </div>
 <Modal isOpen={showEditModal} onClose={() => setShowEditModal(false)} title={`Edit Admin: ${selectedAdmin?.email}`} size="md">
 <form onSubmit={handleEditSubmit}>
 <FormField label="Email" name="email" value={editForm.email || ''} onChange={e => handleFieldChange(e, editForm, setEditForm)} error={formErrors.email} required/>
 <div style={{ marginBottom: '16px' }}>
 <label style={{
 display: 'block',
 marginBottom: '6px',
 fontWeight: 500,
 color: '#374151',
 fontSize: '14px',
 }}>Role</label>
 <select name="role" value={editForm.role || 'admin'} onChange={e => handleFieldChange(e, editForm, setEditForm)} style={{
 width: '100%',
 padding: '10px 12px',
 border: '1px solid #d1d5db',
 borderRadius: '6px',
 fontSize: '14px',
 backgroundColor: '#fff',
 cursor: 'pointer',
 }}>
 <option value="admin">Admin</option>
 <option value="super_admin">Super Admin</option>
 </select>
 </div>
 <div style={{ marginBottom: '20px' }}>
 <FormField label="New Password (leave empty to keep current)" name="password" type="password" value={editForm.password || ''} onChange={e => handleFieldChange(e, editForm, setEditForm)} error={formErrors.password}/>
 </div>
 <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
 <button type="button" onClick={() => setShowEditModal(false)} style={{
 padding: '10px 16px',
 border: '1px solid #d1d5db',
 background: '#fff',
 borderRadius: '6px',
 fontSize: '14px',
 cursor: 'pointer',
 }}>Cancel</button>
 <button type="submit" style={{
 padding: '10px 16px',
 border: 'none',
 background: '#3b82f6',
 color: '#fff',
 borderRadius: '6px',
 fontSize: '14px',
 cursor: 'pointer',
 }}>Save Changes</button>
 </div>
 </form>
 </Modal>
 <Modal isOpen={showCreateModal} onClose={() => setShowCreateModal(false)} title="Create New Admin" size="md">
 <form onSubmit={handleCreateSubmit}>
 <FormField label="Email" name="email" value={createForm.email || ''} onChange={e => handleFieldChange(e, createForm, setCreateForm)} error={formErrors.email} required/>
 <FormField label="Password" name="password" type="password" value={createForm.password || ''} onChange={e => handleFieldChange(e, createForm, setCreateForm)} error={formErrors.password} required/>
 <div style={{ marginBottom: '16px' }}>
 <label style={{
 display: 'block',
 marginBottom: '6px',
 fontWeight: 500,
 color: '#374151',
 fontSize: '14px',
 }}>Role</label>
 <select name="role" value={createForm.role || 'admin'} onChange={e => handleFieldChange(e, createForm, setCreateForm)} style={{
 width: '100%',
 padding: '10px 12px',
 border: '1px solid #d1d5db',
 borderRadius: '6px',
 fontSize: '14px',
 backgroundColor: '#fff',
 cursor: 'pointer',
 }}>
 <option value="admin">Admin</option>
 <option value="super_admin">Super Admin</option>
 </select>
 </div>
 <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
 <button type="button" onClick={() => setShowCreateModal(false)} style={{
 padding: '10px 16px',
 border: '1px solid #d1d5db',
 background: '#fff',
 borderRadius: '6px',
 fontSize: '14px',
 cursor: 'pointer',
 }}>Cancel</button>
 <button type="submit" style={{
 padding: '10px 16px',
 border: 'none',
 background: '#3b82f6',
 color: '#fff',
 borderRadius: '6px',
 fontSize: '14px',
 cursor: 'pointer',
 }}>Create Admin</button>
 </div>
 </form>
 </Modal>
 </div>);
}
function ItemsPanel({ onToast }) {
 const [items, setItems] = useState([]);
 const [total, setTotal] = useState(0);
 const [page, setPage] = useState(1);
 const [search, setSearch] = useState('');
 const [statusFilter, setStatusFilter] = useState('');
 useEffect(() => {
 loadItems();
 }, [page, search, statusFilter]);
 const loadItems = async () => {
 try {
 const res = await fetch(`${API_URL}/api/admin/items?page=${page}&search=${encodeURIComponent(search)}&status=${statusFilter}`);
 const data = await res.json();
 setItems(data.items || []);
 setTotal(data.total || 0);
 }
 catch (e) {
 onToast('Failed to load items', 'error');
 }
 };
 const handleStatusChange = async (itemId, status) => {
 try {
 await fetch(`${API_URL}/api/admin/items/${itemId}`, {
 method: 'PATCH',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ status }),
 });
 loadItems();
 onToast(`Item ${status}`, 'success');
 }
 catch (e) {
 onToast('Failed to update item', 'error');
 }
 };
 const handleDelete = async (itemId) => {
 if (!confirm('Are you sure you want to delete this item?'))
 return;
 try {
 await fetch(`${API_URL}/api/admin/items/${itemId}`, { method: 'DELETE' });
 loadItems();
 onToast('Item deleted', 'success');
 }
 catch (e) {
 onToast('Failed to delete item', 'error');
 }
 };
 return (<div>
 <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
 <div>
 <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '8px', color: '#1f2937' }}>Items</h2>
 <div style={{ fontSize: '13px', color: '#6b7280' }}>{formatNumber(total)} total items</div>
 </div>
 </div>
 <div style={{ background: '#fff', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.06)', overflow: 'hidden' }}>
 <div style={{ padding: '16px', borderBottom: '1px solid #eee', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
 <input type="text" placeholder="Search by title, PID, seller..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} style={{
 flex: '1',
 minWidth: '200px',
 padding: '10px 12px',
 border: '1px solid #d1d5db',
 borderRadius: '6px',
 fontSize: '14px',
 }}/>
 <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1); }} style={{
 padding: '10px 12px',
 border: '1px solid #d1d5db',
 borderRadius: '6px',
 fontSize: '14px',
 backgroundColor: '#fff',
 cursor: 'pointer',
 }}>
 <option value="">All Status</option>
 <option value="active">Active</option>
 <option value="sold">Sold</option>
 <option value="delisted">Delisted</option>
 </select>
 </div>
 <table style={{ width: '100%', borderCollapse: 'collapse' }}>
 <thead>
 <tr style={{ background: '#f9fafb' }}>
 <th style={{ padding: '12px', textAlign: 'left', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Item</th>
 <th style={{ padding: '12px', textAlign: 'left', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Seller</th>
 <th style={{ padding: '12px', textAlign: 'center', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Price</th>
 <th style={{ padding: '12px', textAlign: 'center', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Status</th>
 <th style={{ padding: '12px', textAlign: 'right', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Actions</th>
 </tr>
 </thead>
 <tbody>
 {items.map(item => (<tr key={item.id} style={{ borderBottom: '1px solid #f3f4f6' }} onMouseEnter={e => e.currentTarget.style.background = '#f9fafb'} onMouseLeave={e => e.currentTarget.style.background = '#fff'}>
 <td style={{ padding: '12px' }}>
 <div>
 <div style={{ fontWeight: 500, color: '#1f2937' }}>{item.title}</div>
 <div style={{ fontSize: '12px', color: '#6b7280' }}>PID: {item.pid}</div>
 </div>
 </td>
 <td style={{ padding: '12px' }}>
 <div style={{ fontSize: '14px', color: '#374151' }}>{item.sellerName}</div>
 </td>
 <td style={{ padding: '12px', textAlign: 'center' }}>
 <div style={{ fontSize: '14px', fontWeight: 500, color: '#1f2937' }}>{item.price}</div>
 </td>
 <td style={{ padding: '12px', textAlign: 'center' }}>
 <span style={{
 padding: '4px 10px',
 borderRadius: '20px',
 fontSize: '12px',
 fontWeight: 500,
 background: item.status === 'active' ? '#d1fae5' : item.status === 'sold' ? '#dbeafe' : '#fef3c7',
 color: item.status === 'active' ? '#059669' : item.status === 'sold' ? '#1d4ed8' : '#d97706',
 }}>
 {item.status}
 </span>
 </td>
 <td style={{ padding: '12px', textAlign: 'right' }}>
 <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
 <select value={item.status} onChange={e => handleStatusChange(item.id, e.target.value)} style={{
 padding: '4px 8px',
 border: '1px solid #d1d5db',
 borderRadius: '4px',
 fontSize: '12px',
 backgroundColor: '#fff',
 cursor: 'pointer',
 }}>
 <option value="active">Active</option>
 <option value="sold">Sold</option>
 <option value="delisted">Delisted</option>
 </select>
 <button onClick={() => handleDelete(item.id)} style={{
 padding: '4px 8px',
 background: '#fee2e2',
 border: 'none',
 borderRadius: '4px',
 fontSize: '12px',
 color: '#dc2626',
 cursor: 'pointer',
 }}>Delete</button>
 </div>
 </td>
 </tr>))}
 </tbody>
 </table>
 {items.length === 0 && (<div style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>
 No items found
 </div>)}
 </div>
 <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'center', gap: '8px' }}>
 {Array.from({ length: Math.ceil(total / 20) }, (_, i) => i + 1).map(p => (<button key={p} onClick={() => setPage(p)} style={{
 padding: '8px 12px',
 border: p === page ? '1px solid #3b82f6' : '1px solid #d1d5db',
 background: p === page ? '#3b82f6' : '#fff',
 color: p === page ? '#fff' : '#374151',
 borderRadius: '4px',
 cursor: 'pointer',
 }}>
 {p}
 </button>))}
 </div>
 </div>);
}
function ReviewsPanel({ onToast }) {
 const [reviews, setReviews] = useState([]);
 const [total, setTotal] = useState(0);
 const [page, setPage] = useState(1);
 useEffect(() => {
 loadReviews();
 }, [page]);
 const loadReviews = async () => {
 try {
 const res = await fetch(`${API_URL}/api/admin/reviews?page=${page}`);
 const data = await res.json();
 setReviews(data.reviews || []);
 setTotal(data.total || 0);
 }
 catch (e) {
 onToast('Failed to load reviews', 'error');
 }
 };
 const handleDelete = async (reviewId) => {
 if (!confirm('Are you sure you want to delete this review?'))
 return;
 try {
 await fetch(`${API_URL}/api/admin/reviews/${reviewId}`, { method: 'DELETE' });
 loadReviews();
 onToast('Review deleted', 'success');
 }
 catch (e) {
 onToast('Failed to delete review', 'error');
 }
 };
 return (<div>
 <div style={{ marginBottom: '20px' }}>
 <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '8px', color: '#1f2937' }}>Reviews</h2>
 <div style={{ fontSize: '13px', color: '#6b7280' }}>{formatNumber(total)} total reviews</div>
 </div>
 <div style={{ background: '#fff', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.06)', overflow: 'hidden' }}>
 <table style={{ width: '100%', borderCollapse: 'collapse' }}>
 <thead>
 <tr style={{ background: '#f9fafb' }}>
 <th style={{ padding: '12px', textAlign: 'left', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Reviewer</th>
 <th style={{ padding: '12px', textAlign: 'left', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Seller</th>
 <th style={{ padding: '12px', textAlign: 'center', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Rating</th>
 <th style={{ padding: '12px', textAlign: 'left', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Comment</th>
 <th style={{ padding: '12px', textAlign: 'right', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Actions</th>
 </tr>
 </thead>
 <tbody>
 {reviews.map(review => (<tr key={review.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
 <td style={{ padding: '12px' }}>
 <div style={{ fontSize: '14px', fontWeight: 500, color: '#1f2937' }}>{review.reviewer_name || 'Unknown'}</div>
 </td>
 <td style={{ padding: '12px' }}>
 <div style={{ fontSize: '14px', color: '#374151' }}>{review.seller_name || 'Unknown'}</div>
 </td>
 <td style={{ padding: '12px', textAlign: 'center' }}>
 <div style={{ fontSize: '14px', fontWeight: 500, color: '#f59e0b' }}>
 {'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}
 </div>
 </td>
 <td style={{ padding: '12px' }}>
 <div style={{ fontSize: '13px', color: '#6b7280', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
 {review.comment || '-'}
 </div>
 </td>
 <td style={{ padding: '12px', textAlign: 'right' }}>
 <button onClick={() => handleDelete(review.id)} style={{
 padding: '6px 10px',
 background: '#fee2e2',
 border: 'none',
 borderRadius: '4px',
 fontSize: '12px',
 color: '#dc2626',
 cursor: 'pointer',
 }}>Delete</button>
 </td>
 </tr>))}
 </tbody>
 </table>
 {reviews.length === 0 && (<div style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>
 No reviews found
 </div>)}
 </div>
 <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'center', gap: '8px' }}>
 {Array.from({ length: Math.ceil(total / 20) }, (_, i) => i + 1).map(p => (<button key={p} onClick={() => setPage(p)} style={{
 padding: '8px 12px',
 border: p === page ? '1px solid #3b82f6' : '1px solid #d1d5db',
 background: p === page ? '#3b82f6' : '#fff',
 color: p === page ? '#fff' : '#374151',
 borderRadius: '4px',
 cursor: 'pointer',
 }}>
 {p}
 </button>))}
 </div>
 </div>);
}
function TagsPanel({ onToast }) {
 const [tags, setTags] = useState([]);
 const [showCreateModal, setShowCreateModal] = useState(false);
 const [showEditModal, setShowEditModal] = useState(false);
 const [selectedTag, setSelectedTag] = useState(null);
 const [form, setForm] = useState({});
 const [formErrors, setFormErrors] = useState({});
 useEffect(() => {
 loadTags();
 }, []);
 const loadTags = async () => {
 try {
 const res = await fetch(`${API_URL}/api/admin/tags`);
 const data = await res.json();
 setTags(data.tags || []);
 }
 catch (e) {
 onToast('Failed to load tags', 'error');
 }
 };
 const validateTagForm = (tagForm) => {
 const errors = {};
 if (!tagForm.slug)
 errors.slug = 'Slug is required';
 if (!tagForm.group)
 errors.group = 'Group is required';
 if (!tagForm.nameEn)
 errors.nameEn = 'Name is required';
 return errors;
 };
 const handleCreate = async (e) => {
 e.preventDefault();
 const errors = validateTagForm(form);
 if (Object.keys(errors).length > 0) {
 setFormErrors(errors);
 return;
 }
 try {
 await fetch(`${API_URL}/api/admin/tags`, {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify(form),
 });
 setShowCreateModal(false);
 setForm({});
 loadTags();
 onToast('Tag created', 'success');
 }
 catch (e) {
 onToast('Failed to create tag', 'error');
 }
 };
 const handleEdit = async (e) => {
 e.preventDefault();
 const errors = validateTagForm(form);
 if (Object.keys(errors).length > 0) {
 setFormErrors(errors);
 return;
 }
 try {
 await fetch(`${API_URL}/api/admin/tags/${selectedTag.slug}`, {
 method: 'PUT',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify(form),
 });
 setShowEditModal(false);
 loadTags();
 onToast('Tag updated', 'success');
 }
 catch (e) {
 onToast('Failed to update tag', 'error');
 }
 };
 const handleDelete = async (slug) => {
 if (!confirm('Are you sure you want to delete this tag?'))
 return;
 try {
 await fetch(`${API_URL}/api/admin/tags/${slug}`, { method: 'DELETE' });
 loadTags();
 onToast('Tag deleted', 'success');
 }
 catch (e) {
 onToast('Failed to delete tag', 'error');
 }
 };
 const openEditModal = (tag) => {
 setSelectedTag(tag);
 setForm({ slug: tag.slug, group: tag.group, nameEn: tag.nameEn, synonyms: tag.synonyms });
 setFormErrors({});
 setShowEditModal(true);
 };
 return (<div>
 <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
 <div>
 <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '8px', color: '#1f2937' }}>Tags</h2>
 <div style={{ fontSize: '13px', color: '#6b7280' }}>{tags.length} total tags</div>
 </div>
 <ActionButton onClick={() => setShowCreateModal(true)} variant="primary" size="md">
 + Add Tag
 </ActionButton>
 </div>
 <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
 {tags.map(tag => (<div key={tag.slug} style={{
 background: '#fff',
 padding: '12px',
 borderRadius: '8px',
 boxShadow: '0 2px 4px rgba(0,0,0,0.04)',
 minWidth: '200px',
 borderLeft: `3px solid ${COLORS[tag.slug.charCodeAt(0) % COLORS.length]}`,
 }}>
 <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '8px' }}>
 <div>
 <div style={{ fontWeight: 600, color: '#1f2937' }}>{tag.nameEn}</div>
 <div style={{ fontSize: '12px', color: '#6b7280' }}>{tag.slug}</div>
 </div>
 <div style={{ display: 'flex', gap: '4px' }}>
 <button onClick={() => openEditModal(tag)} style={{
 background: '#e5e7eb',
 border: 'none',
 borderRadius: '4px',
 padding: '4px 8px',
 fontSize: '11px',
 cursor: 'pointer',
 }}>Edit</button>
 <button onClick={() => handleDelete(tag.slug)} style={{
 background: '#fee2e2',
 border: 'none',
 borderRadius: '4px',
 padding: '4px 8px',
 fontSize: '11px',
 color: '#dc2626',
 cursor: 'pointer',
 }}>Del</button>
 </div>
 </div>
 <div style={{ fontSize: '12px', color: '#374151', marginBottom: '4px' }}>Group: {tag.group}</div>
 {tag.synonyms && tag.synonyms.length > 0 && (<div style={{ fontSize: '12px', color: '#6b7280' }}>
 Synonyms: {tag.synonyms.join(', ')}
 </div>)}
 </div>))}
 </div>
 <Modal isOpen={showCreateModal} onClose={() => setShowCreateModal(false)} title="Create Tag">
 <form onSubmit={handleCreate}>
 <FormField label="Slug" name="slug" value={form.slug || ''} onChange={e => setForm({ ...form, slug: e.target.value })} error={formErrors.slug} required/>
 <FormField label="Group" name="group" value={form.group || ''} onChange={e => setForm({ ...form, group: e.target.value })} error={formErrors.group} required/>
 <FormField label="Name (EN)" name="nameEn" value={form.nameEn || ''} onChange={e => setForm({ ...form, nameEn: e.target.value })} error={formErrors.nameEn} required/>
 <FormField label="Synonyms (comma separated)" name="synonyms" value={form.synonyms?.join(', ') || ''} onChange={e => setForm({ ...form, synonyms: e.target.value.split(',').map(s => s.trim()).filter(s => s) })} />
 <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
 <button type="button" onClick={() => setShowCreateModal(false)} style={{ padding: '10px 16px', border: '1px solid #d1d5db', background: '#fff', borderRadius: '6px', fontSize: '14px', cursor: 'pointer' }}>Cancel</button>
 <button type="submit" style={{ padding: '10px 16px', border: 'none', background: '#3b82f6', color: '#fff', borderRadius: '6px', fontSize: '14px', cursor: 'pointer' }}>Create Tag</button>
 </div>
 </form>
 </Modal>
 <Modal isOpen={showEditModal} onClose={() => setShowEditModal(false)} title="Edit Tag">
 <form onSubmit={handleEdit}>
 <FormField label="Slug" name="slug" value={form.slug || ''} onChange={e => setForm({ ...form, slug: e.target.value })} error={formErrors.slug} required/>
 <FormField label="Group" name="group" value={form.group || ''} onChange={e => setForm({ ...form, group: e.target.value })} error={formErrors.group} required/>
 <FormField label="Name (EN)" name="nameEn" value={form.nameEn || ''} onChange={e => setForm({ ...form, nameEn: e.target.value })} error={formErrors.nameEn} required/>
 <FormField label="Synonyms (comma separated)" name="synonyms" value={form.synonyms?.join(', ') || ''} onChange={e => setForm({ ...form, synonyms: e.target.value.split(',').map(s => s.trim()).filter(s => s) })} />
 <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
 <button type="button" onClick={() => setShowEditModal(false)} style={{ padding: '10px 16px', border: '1px solid #d1d5db', background: '#fff', borderRadius: '6px', fontSize: '14px', cursor: 'pointer' }}>Cancel</button>
 <button type="submit" style={{ padding: '10px 16px', border: 'none', background: '#3b82f6', color: '#fff', borderRadius: '6px', fontSize: '14px', cursor: 'pointer' }}>Save Changes</button>
 </div>
 </form>
 </Modal>
 </div>);
}
function StatsPanel({ onToast }) {
 const [usage, setUsage] = useState([]);
 useEffect(() => {
 loadUsage();
 }, []);
 const loadUsage = async () => {
 try {
 const res = await fetch(`${API_URL}/api/admin/usage?days=30`);
 const data = await res.json();
 setUsage(data.usage || []);
 }
 catch (e) {
 onToast('Failed to load stats', 'error');
 }
 };
 return (<div>
 <h2 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '20px', color: '#1f2937' }}>Usage Stats (Last 30 Days)</h2>
 <div style={{ background: '#fff', padding: '20px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
 <table style={{ width: '100%', borderCollapse: 'collapse' }}>
 <thead>
 <tr style={{ background: '#f9fafb' }}>
 <th style={{ padding: '12px', textAlign: 'left', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Date</th>
 <th style={{ padding: '12px', textAlign: 'right', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Posts</th>
 <th style={{ padding: '12px', textAlign: 'right', fontSize: '13px', fontWeight: 600, color: '#374151', borderBottom: '1px solid #eee' }}>Views</th>
 </tr>
 </thead>
 <tbody>
 {usage.map(row => (<tr key={row.usage_date} style={{ borderBottom: '1px solid #f3f4f6' }}>
 <td style={{ padding: '10px' }}>
 <div style={{ fontSize: '14px', color: '#374151' }}>{row.usage_date}</div>
 </td>
 <td style={{ padding: '10px', textAlign: 'right' }}>
 <div style={{ fontSize: '14px', fontWeight: 500, color: '#10b981' }}>{formatNumber(row.posts || 0)}</div>
 </td>
 <td style={{ padding: '10px', textAlign: 'right' }}>
 <div style={{ fontSize: '14px', fontWeight: 500, color: '#3b82f6' }}>{formatNumber(row.views || 0)}</div>
 </td>
 </tr>))}
 </tbody>
 </table>
 {usage.length === 0 && (<div style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>
 No usage data found
 </div>)}
 </div>
 </div>);
}
function AdminPage() {
 const [loggedIn, setLoggedIn] = useState(false);
 const [adminUser, setAdminUser] = useState(null);
 const [adminRole, setAdminRole] = useState(null);
 const [activeTab, setActiveTab] = useState('dashboard');
 const [stats, setStats] = useState({});
 const [toast, setToast] = useState(null);
 const [loginForm, setLoginForm] = useState({ email: '', password: '' });
 const [loginError, setLoginError] = useState('');
 useEffect(() => {
 checkAuth();
 }, []);
 useEffect(() => {
 if (loggedIn) {
 loadStats();
 }
 }, [loggedIn]);
 const checkAuth = async () => {
 try {
 const res = await fetch(`${API_URL}/api/admin/verify`);
 if (res.ok) {
 const data = await res.json();
 setLoggedIn(true);
 setAdminUser(data.email);
 setAdminRole(data.role);
 }
 }
 catch (e) {
 setLoggedIn(false);
 }
 };
 const loadStats = async () => {
 try {
 const res = await fetch(`${API_URL}/api/admin/stats`);
 const data = await res.json();
 setStats(data);
 }
 catch (e) {
 showToast('Failed to load stats', 'error');
 }
 };
 const handleLogin = async (e) => {
 e.preventDefault();
 setLoginError('');
 try {
 const res = await fetch(`${API_URL}/api/admin/login`, {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify(loginForm),
 });
 if (res.ok) {
 const data = await res.json();
 setLoggedIn(true);
 setAdminUser(data.email);
 setAdminRole(data.role);
 showToast('Login successful', 'success');
 }
 else {
 const error = await res.json();
 setLoginError(error.error || 'Invalid credentials');
 }
 }
 catch (e) {
 setLoginError('Failed to login');
 }
 };
 const handleLogout = async () => {
 try {
 await fetch(`${API_URL}/api/admin/logout`, { method: 'POST' });
 setLoggedIn(false);
 setAdminUser(null);
 setAdminRole(null);
 showToast('Logged out', 'success');
 }
 catch (e) {
 showToast('Failed to logout', 'error');
 }
 };
 const showToast = (message, type = 'info') => {
 setToast({ message, type });
 setTimeout(() => setToast(null), 3000);
 };
 const tabs = [
 { id: 'dashboard', label: 'Dashboard', icon: '📊' },
 { id: 'users', label: 'Users', icon: '👥' },
 { id: 'admins', label: 'Admins', icon: '🔧', superAdminOnly: true },
 { id: 'items', label: 'Items', icon: '🎯' },
 { id: 'reviews', label: 'Reviews', icon: '⭐' },
 { id: 'tags', label: 'Tags', icon: '🏷️' },
 { id: 'stats', label: 'Stats', icon: '📈' },
 ];
 if (!loggedIn) {
 return (<div style={{
 minHeight: '100vh',
 display: 'flex',
 alignItems: 'center',
 justifyContent: 'center',
 background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
 padding: '20px',
 }}>
 <div style={{
 background: '#fff',
 padding: '40px',
 borderRadius: '16px',
 boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
 width: '100%',
 maxWidth: '400px',
 }}>
 <div style={{ textAlign: 'center', marginBottom: '30px' }}>
 <div style={{ fontSize: '48px', marginBottom: '12px' }}>🔧</div>
 <h1 style={{ fontSize: '24px', fontWeight: 700, margin: 0, color: '#1f2937' }}>Admin Panel</h1>
 <p style={{ color: '#6b7280', fontSize: '14px' }}>Sign in to manage the system</p>
 </div>
 <form onSubmit={handleLogin}>
 <div style={{ marginBottom: '16px' }}>
 <label style={{ display: 'block', marginBottom: '6px', fontWeight: 500, color: '#374151' }}>Email</label>
 <input type="email" value={loginForm.email} onChange={e => setLoginForm({ ...loginForm, email: e.target.value })} placeholder="admin@example.com" required style={{
 width: '100%',
 padding: '12px',
 border: '1px solid #d1d5db',
 borderRadius: '8px',
 fontSize: '14px',
 outline: 'none',
 transition: 'border-color 0.2s',
 }} onFocus={e => e.target.style.borderColor = '#3b82f6'} onBlur={e => e.target.style.borderColor = '#d1d5db'}/>
 </div>
 <div style={{ marginBottom: '20px' }}>
 <label style={{ display: 'block', marginBottom: '6px', fontWeight: 500, color: '#374151' }}>Password</label>
 <input type="password" value={loginForm.password} onChange={e => setLoginForm({ ...loginForm, password: e.target.value })} placeholder="Enter password" required style={{
 width: '100%',
 padding: '12px',
 border: '1px solid #d1d5db',
 borderRadius: '8px',
 fontSize: '14px',
 outline: 'none',
 transition: 'border-color 0.2s',
 }} onFocus={e => e.target.style.borderColor = '#3b82f6'} onBlur={e => e.target.style.borderColor = '#d1d5db'}/>
 </div>
 {loginError && (<div style={{ color: '#ef4444', fontSize: '13px', marginBottom: '16px', textAlign: 'center' }}>{loginError}</div>)}
 <button type="submit" style={{
 width: '100%',
 padding: '14px',
 background: '#3b82f6',
 color: '#fff',
 border: 'none',
 borderRadius: '8px',
 fontSize: '16px',
 fontWeight: 600,
 cursor: 'pointer',
 transition: 'background 0.2s',
 }} onMouseEnter={e => e.target.style.background = '#2563eb'} onMouseLeave={e => e.target.style.background = '#3b82f6'}>
 Sign In
 </button>
 </form>
 </div>
 </div>);
 }
 return (<div style={{
 minHeight: '100vh',
 background: '#f3f4f6',
 display: 'flex',
 }}>
 <aside style={{
 width: '240px',
 background: '#1f2937',
 color: '#fff',
 padding: '20px 0',
 position: 'fixed',
 left: 0,
 top: 0,
 bottom: 0,
 overflowY: 'auto',
 zIndex: 100,
 }}>
 <div style={{ padding: '0 20px 20px', borderBottom: '1px solid #374151' }}>
 <div style={{ fontSize: '20px', fontWeight: 700 }}>🔧 Admin</div>
 <div style={{ fontSize: '12px', color: '#9ca3af' }}>Control Panel</div>
 </div>
 <nav style={{ marginTop: '20px' }}>
 {tabs.filter(tab => !tab.superAdminOnly || adminRole === 'super_admin').map(tab => (<button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{
 width: '100%',
 padding: '12px 20px',
 textAlign: 'left',
 background: activeTab === tab.id ? '#374151' : 'transparent',
 border: 'none',
 color: activeTab === tab.id ? '#fff' : '#9ca3af',
 fontSize: '14px',
 cursor: 'pointer',
 display: 'flex',
 alignItems: 'center',
 gap: '10px',
 transition: 'background 0.2s',
 }} onMouseEnter={e => e.target.style.background = activeTab === tab.id ? '#374151' : '#37415180'}>
 <span>{tab.icon}</span>
 <span>{tab.label}</span>
 {tab.superAdminOnly && (<span style={{ marginLeft: 'auto', fontSize: '10px', background: '#dc2626', padding: '2px 6px', borderRadius: '10px' }}>SA</span>)}
 </button>))}
 </nav>
 <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '20px', borderTop: '1px solid #374151' }}>
 <div style={{ fontSize: '13px', color: '#9ca3af', marginBottom: '8px' }}>
 {adminUser}
 {adminRole === 'super_admin' && (<span style={{ marginLeft: '8px', fontSize: '10px', background: '#dc2626', padding: '2px 6px', borderRadius: '10px' }}>Super Admin</span>)}
 </div>
 <button onClick={handleLogout} style={{
 width: '100%',
 padding: '10px',
 background: '#dc2626',
 color: '#fff',
 border: 'none',
 borderRadius: '6px',
 fontSize: '13px',
 cursor: 'pointer',
 }}>
 Logout
 </button>
 </div>
 </aside>
 <main style={{
 flex: 1,
 marginLeft: '240px',
 padding: '24px',
 }}>
 {toast && (<Toast message={toast.message} type={toast.type} onClose={() => setToast(null)}/>)}
 {activeTab === 'dashboard' && <DashboardPanel stats={stats}/>}
 {activeTab === 'users' && <UsersPanel onToast={showToast}/>}
 {activeTab === 'admins' && <AdminsPanel adminRole={adminRole} onToast={showToast}/>}
 {activeTab === 'items' && <ItemsPanel onToast={showToast}/>}
 {activeTab === 'reviews' && <ReviewsPanel onToast={showToast}/>}
 {activeTab === 'tags' && <TagsPanel onToast={showToast}/>}
 {activeTab === 'stats' && <StatsPanel onToast={showToast}/>}
 </main>
 <style>{`
 @media (max-width: 768px) {
 aside {
 width: 100%;
 height: auto;
 position: relative;
 }
 main {
 margin-left: 0;
 padding: 16px;
 }
 }
 `}</style>
 </div>);
}
export default AdminPage;