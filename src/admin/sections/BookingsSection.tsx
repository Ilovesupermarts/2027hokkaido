import { BedDouble, Car, Ticket, TrainFront } from 'lucide-react'
import { useState } from 'react'
import type { ItineraryBundle } from '../../types/itinerary'
import { CARD_CLS } from '../ui'
import { AccommodationsSection } from './AccommodationsSection'
import { CarRentalBookingsSubSection } from './CarRentalBookingsSubSection'
import { ShinkansenBookingsSubSection } from './ShinkansenBookingsSubSection'

export type BookingSubSection = 'accommodation' | 'car-rental' | 'shinkansen'

interface BookingsSectionProps {
  bundle: ItineraryBundle
  onChange: (updater: (prev: ItineraryBundle) => ItineraryBundle) => void
  onOpenPublish?: () => void
  initialSubSection?: BookingSubSection
}

export function BookingsSection({
  bundle,
  onChange,
  onOpenPublish,
  initialSubSection = 'accommodation',
}: BookingsSectionProps) {
  const [activeSub, setActiveSub] =
    useState<BookingSubSection>(initialSubSection)

  const accommodationCount = bundle.accommodations.length
  const carRentalCount = (bundle.carRentals ?? []).length
  const shinkansenCount = (bundle.shinkansenBookings ?? []).length
  const totalBookings = accommodationCount + carRentalCount + shinkansenCount

  const subSections: {
    id: BookingSubSection
    label: string
    subtitle: string
    count: number
    icon: typeof BedDouble
  }[] = [
    {
      id: 'accommodation',
      label: 'Accommodation',
      subtitle: 'Hotels, ryokans & lodging',
      count: accommodationCount,
      icon: BedDouble,
    },
    {
      id: 'car-rental',
      label: 'Car Rental',
      subtitle: 'Vehicle, pick-up & drop-off',
      count: carRentalCount,
      icon: Car,
    },
    {
      id: 'shinkansen',
      label: 'Shinkansen',
      subtitle: 'Bullet trains, car & seats',
      count: shinkansenCount,
      icon: TrainFront,
    },
  ]

  return (
    <div className="space-y-5">
      {/* Bookings Header + 3 Big Sub-Section Switcher Cards */}
      <section className={CARD_CLS}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1B365D] text-white">
              <Ticket className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[#111827]">Bookings</h2>
                <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 font-mono-code text-[10.5px] font-semibold text-[#475569]">
                  {totalBookings} total
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Choose a category below to manage your{' '}
                <strong>Accommodation</strong>, <strong>Car Rental</strong>, and{' '}
                <strong>Shinkansen</strong> bookings. Upload booking screenshots
                so everyone can see them on the main app under{' '}
                <strong>Bookings</strong>.
              </p>
            </div>
          </div>
        </div>

        {/* Sub-section Tabs */}
        <div
          role="tablist"
          aria-label="Booking categories"
          className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3"
        >
          {subSections.map((sub) => {
            const Icon = sub.icon
            const active = activeSub === sub.id
            return (
              <button
                key={sub.id}
                id={`admin-bookings-tab-${sub.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSub(sub.id)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-all ${
                  active
                    ? 'border-[#1B365D] bg-[#1B365D] text-white shadow-sm'
                    : 'border-[#DCE2EC] bg-[#FAFBFD] text-[#111827] hover:border-[#1B365D]/40 hover:bg-white'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      active
                        ? 'bg-white/18 text-white'
                        : 'bg-[#1B365D]/8 text-[#1B365D]'
                    }`}
                  >
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold sm:text-sm">
                      {sub.label}
                    </div>
                    <div
                      className={`truncate text-[11px] ${
                        active ? 'text-white/80' : 'text-[#64748B]'
                      }`}
                    >
                      {sub.subtitle}
                    </div>
                  </div>
                </div>

                <span
                  className={`shrink-0 rounded-lg px-2 py-0.5 font-mono-code text-xs font-bold ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-[#E2E8F0]/75 text-[#334155]'
                  }`}
                >
                  {sub.count}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Active Sub-section Content */}
      <div role="tabpanel" aria-label={`${activeSub} bookings`}>
        {activeSub === 'accommodation' && (
          <AccommodationsSection
            bundle={bundle}
            onChange={onChange}
            onOpenPublish={onOpenPublish}
          />
        )}

        {activeSub === 'car-rental' && (
          <CarRentalBookingsSubSection
            bundle={bundle}
            onChange={onChange}
            onOpenPublish={onOpenPublish}
          />
        )}

        {activeSub === 'shinkansen' && (
          <ShinkansenBookingsSubSection
            bundle={bundle}
            onChange={onChange}
            onOpenPublish={onOpenPublish}
          />
        )}
      </div>
    </div>
  )
}
