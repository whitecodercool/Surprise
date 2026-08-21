import StatusCard from '../GhostStack/StatusCard'
import ToggleRow from '../GhostStack/ToggleRow'

export default function SecuritySettings() {
  return (
    <div className="settings-section">
      <div className="settings-section-intro">
        <div>
          <h2>Security posture</h2>
          <p>Ghost enforces these protections in Electron before untrusted page code is loaded.</p>
        </div>
      </div>
      <StatusCard id="gs-conn-security" title="Connection Security">
        <ToggleRow
          id="gs-https"
          label="HTTPS only mode"
          description="HTTP navigation is upgraded automatically"
          checked
          onChange={() => {}}
          disabled
        />
        <ToggleRow
          id="gs-ssl-detect"
          label="Certificate validation"
          description="Invalid public certificates are rejected"
          checked
          onChange={() => {}}
          disabled
        />
        <ToggleRow
          id="gs-csp"
          label="Site security policies"
          description="CSP, Trusted Types, frame, and MIME protections preserved"
          checked
          onChange={() => {}}
          disabled
        />
        <ToggleRow
          id="gs-sandbox"
          label="Renderer sandbox"
          description="Remote pages run without Node.js access"
          checked
          onChange={() => {}}
          disabled
        />
      </StatusCard>
      <StatusCard id="gs-cert-info" title="Network Certificate">
        <div className="flex items-center gap-2 mb-2">
          <div style={{ width: 8, height: 8, borderRadius: 4, background: '#4ade80' }} />
          <span style={{ fontSize: 13, color: '#4ade80' }}>
            Public certificate validation active
          </span>
        </div>
        <p style={{ fontSize: 12, color: '#78839d' }}>
          Only Ghost’s loopback services may use locally trusted certificates.
        </p>
      </StatusCard>
      <StatusCard id="gs-permissions" title="Sensitive Permissions">
        {[
          ['Camera & microphone', 'Blocked until a permission UI is available'],
          ['Location', 'Blocked by the session permission policy'],
          ['Notifications', 'Blocked by default'],
          ['USB, serial & HID', 'Device access blocked'],
          ['WebRTC direct UDP', 'Non-proxied routes disabled']
        ].map(([label, description], index) => (
          <ToggleRow
            key={label}
            id={`gs-permission-${index}`}
            label={label}
            description={description}
            checked={false}
            onChange={() => {}}
            disabled
          />
        ))}
      </StatusCard>
    </div>
  )
}
