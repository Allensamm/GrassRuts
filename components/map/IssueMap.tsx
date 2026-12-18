'use client'

import { useEffect } from 'react'
import { MapContainer, TileLayer, Popup, useMap } from 'react-leaflet'
import MarkerClusterGroup from 'react-leaflet-cluster'
import { Marker } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import Link from '@/components/ui/Link'
import { MapPinOff } from 'lucide-react'
import { issueRef } from '@/lib/utils'
import { statusLabel } from '@/components/ui/Badge'

// Nigeria bounds
const NIGERIA_CENTER: [number, number] = [9.082, 8.6753]
const NIGERIA_ZOOM = 6

// Mirrors the status palette in globals.css (Leaflet markers are plain HTML)
const STATUS_COLORS: Record<string, string> = {
  pending: '#6b7480',
  high_priority: '#d4361f',
  in_review: '#2f63d6',
  resolved: '#d38a00',
  verified: '#138a51',
}

function createMarkerIcon(status: string) {
  const color = STATUS_COLORS[status] ?? STATUS_COLORS.pending
  return L.divIcon({
    html: `<span style="display:block;width:18px;height:18px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 0 0 1px rgba(17,21,24,.35),0 2px 6px rgba(17,21,24,.25)"></span>`,
    className: '',
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    popupAnchor: [0, -10],
  })
}

function FitBounds({ issues }: { issues: IssueMapItem[] }) {
  const map = useMap()
  useEffect(() => {
    const withCoords = issues.filter((i) => i.lat && i.lng)
    if (withCoords.length > 0) {
      const bounds = L.latLngBounds(withCoords.map((i) => [i.lat!, i.lng!]))
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 })
    }
  }, [issues, map])
  return null
}

export interface IssueMapItem {
  id: string
  title: string
  status: string
  report_count: number
  threshold: number
  lat: number | null
  lng: number | null
  category_icon: string
  category_name: string
  lga_name: string
}

interface Props {
  issues: IssueMapItem[]
  fitToIssues?: boolean
}

export default function IssueMap({ issues, fitToIssues }: Props) {
  const withCoords = issues.filter((i) => i.lat && i.lng)

  return (
    <div className="panel h-[min(640px,calc(100vh-220px))] min-h-[380px] w-full overflow-hidden">
      {withCoords.length === 0 ? (
        <div className="flex h-full w-full flex-col items-center justify-center bg-canvas px-6 text-center">
          <MapPinOff size={28} className="text-ink-3" aria-hidden="true" />
          <p className="mt-3 font-semibold text-ink">
            No issues with a location yet
          </p>
          <p className="mt-1 max-w-sm text-sm text-ink-2">
            Issues appear on the map when reporters share their GPS location.
            Use the list view to see every report.
          </p>
        </div>
      ) : (
        <MapContainer
          center={NIGERIA_CENTER}
          zoom={NIGERIA_ZOOM}
          className="w-full h-full"
          zoomControl={true}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {fitToIssues && <FitBounds issues={withCoords} />}
          <MarkerClusterGroup
            chunkedLoading
            maxClusterRadius={60}
            showCoverageOnHover={false}
          >
            {withCoords.map((issue) => (
              <Marker
                key={issue.id}
                position={[issue.lat!, issue.lng!]}
                icon={createMarkerIcon(issue.status)}
              >
                <Popup className="issue-popup" minWidth={220}>
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="mono text-[11.5px] text-ink-3">
                        {issueRef(issue.id)}
                      </span>
                      <span data-status={issue.status} className="tag">
                        {statusLabel(issue.status)}
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-2 text-[14px] font-semibold leading-snug text-ink">
                      {issue.title}
                    </p>
                    <p className="mt-1 text-[12.5px] text-ink-2">
                      {issue.category_name}
                      {issue.lga_name ? ` · ${issue.lga_name}` : ''}
                    </p>
                    <p className="mono mt-1 text-[12px] text-ink-3">
                      {issue.report_count}/{issue.threshold} residents
                    </p>
                    <Link
                      href={`/issues/${issue.id}`}
                      className="button button-primary button-sm mt-3 w-full !text-white"
                    >
                      View issue
                    </Link>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MarkerClusterGroup>
        </MapContainer>
      )}
    </div>
  )
}
