import { deriveCity } from "../../src/events/city.js";
import {
  DuplicateEventCodeError,
  type AdminEventRecord,
  type EventQuery,
  type EventRecord,
  type EventRepository,
  type NewEventRecord,
  type PageWindow,
} from "../../src/events/types.js";

const CREATED_AT = new Date("2026-12-11T12:00:00.000Z");

/**
 * An in-memory stand-in for the Prisma repository. It reproduces the two
 * behaviours the service depends on — the unique code index and the search
 * predicates — so route tests exercise the real service without a database.
 */
export class FakeEventRepository implements EventRepository {
  readonly rows: EventRecord[] = [];
  /** Counts writes so a test can prove validation happens before persistence. */
  createCalls = 0;
  updateCalls = 0;
  addSeatsCalls = 0;
  /** Counts reads so a test can prove a request was refused before the store. */
  findByIdCalls = 0;
  /** Models the event having bookings: the delete then removes nothing. */
  blockedByBookings = false;
  /**
   * The join `pageWithOrganizer` performs: organizer id → the address stored on
   * that user. Defaults mirror the accounts the route specs sign tokens for.
   */
  readonly organizerEmails = new Map<string, string>([
    ["organizer-a", "a@gatepass.test"],
    ["organizer-b", "b@gatepass.test"],
    ["admin-1", "admin@gatepass.test"],
  ]);

  private nextId = 1;

  async create(input: NewEventRecord): Promise<EventRecord> {
    this.createCalls += 1;

    if (this.rows.some((row) => row.code === input.code)) {
      throw new DuplicateEventCodeError(input.code);
    }

    return this.insert(input);
  }

  async findById(id: string): Promise<EventRecord | null> {
    this.findByIdCalls += 1;
    return this.rows.find((row) => row.id === id) ?? null;
  }

  async update(id: string, patch: Partial<NewEventRecord>): Promise<EventRecord | null> {
    this.updateCalls += 1;

    const row = this.rows.find((candidate) => candidate.id === id);
    if (row === undefined) {
      return null;
    }

    if (patch.code !== undefined && this.rows.some((other) => other.id !== id && other.code === patch.code)) {
      throw new DuplicateEventCodeError(patch.code);
    }

    Object.assign(row, patch, { updatedAt: new Date(CREATED_AT.getTime() + this.updateCalls) });
    return row;
  }

  async remove(id: string): Promise<boolean> {
    if (this.blockedByBookings) {
      return false;
    }

    const index = this.rows.findIndex((row) => row.id === id);
    if (index < 0) {
      return false;
    }

    this.rows.splice(index, 1);
    return true;
  }

  async addSeats(id: string, seats: number): Promise<EventRecord | null> {
    this.addSeatsCalls += 1;

    const row = this.rows.find((candidate) => candidate.id === id);
    if (row === undefined) {
      return null;
    }

    row.seatsTotal += seats;
    row.seatsAvailable += seats;
    row.updatedAt = new Date(CREATED_AT.getTime() + this.addSeatsCalls);

    return row;
  }

  async count(query: EventQuery): Promise<number> {
    return this.matching(query).length;
  }

  async page(query: EventQuery, window: PageWindow): Promise<EventRecord[]> {
    return this.slicePage(query, window);
  }

  async pageWithOrganizer(query: EventQuery, window: PageWindow): Promise<AdminEventRecord[]> {
    return this.slicePage(query, window).map((row) => ({
      ...row,
      // A real event's organizer always exists (the foreign key), and the seed
      // users' addresses are in the map; the fallback only keeps a stray fixture
      // from throwing inside the fake.
      organizerEmail: this.organizerEmails.get(row.organizerId) ?? `${row.organizerId}@gatepass.test`,
    }));
  }

  /** The ordering and window both read paths share: a page is one slice. */
  private slicePage(query: EventQuery, { skip, take }: PageWindow): EventRecord[] {
    return this.matching(query)
      .sort((left, right) => left.startsAt.getTime() - right.startsAt.getTime())
      .slice(skip, skip + take);
  }

  /** Test seam: inserts a row as if it had already been published. */
  seed(overrides: Partial<EventRecord> & { code: string }): EventRecord {
    const { code, ...rest } = overrides;
    const id = rest.id ?? this.mintId();
    const venue = rest.venue ?? "Jawahar Kala Kendra, Jaipur";

    const row: EventRecord = {
      id,
      code,
      name: `Event ${code}`,
      venue,
      // The same rule the service applies: a seeded row cannot hold a city the
      // real create path would never have produced.
      city: deriveCity(venue),
      category: "concert",
      startsAt: new Date("2027-02-14T13:30:00.000Z"),
      pricePaise: 100000,
      currency: "INR",
      imageUrl: null,
      seatsTotal: 100,
      seatsAvailable: 100,
      organizerId: "organizer-a",
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
      ...rest,
    };

    this.rows.push(row);
    this.nextId = Math.max(this.nextId, this.rows.length + 1);

    return row;
  }

  private insert(input: NewEventRecord): EventRecord {
    const row: EventRecord = {
      id: this.mintId(),
      currency: "INR",
      seatsAvailable: input.seatsTotal,
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
      ...input,
    };

    this.rows.push(row);

    return row;
  }

  /**
   * The database's ids are `uuid`; a fake that mints "event-1" would answer a
   * lookup the real uuid column refuses, hiding exactly that defect. These are
   * v4-shaped and deterministic so a failure stays reproducible.
   */
  private mintId(): string {
    const id = `00000000-0000-4000-8000-${String(this.nextId).padStart(12, "0")}`;
    this.nextId += 1;
    return id;
  }

  private matching({ filter, upcomingAfter, organizerId }: EventQuery): EventRecord[] {
    return this.rows.filter((row) => {
      if (organizerId !== undefined && row.organizerId !== organizerId) {
        return false;
      }

      if (upcomingAfter !== undefined && row.startsAt.getTime() <= upcomingAfter.getTime()) {
        return false;
      }

      if (filter.q !== undefined) {
        const needle = filter.q.toLowerCase();
        const haystack = `${row.name} ${row.venue}`.toLowerCase();
        if (!haystack.includes(needle)) {
          return false;
        }
      }

      if (filter.venue !== undefined && !row.venue.toLowerCase().includes(filter.venue.toLowerCase())) {
        return false;
      }

      if (
        filter.city !== undefined &&
        row.city.toLowerCase() !== filter.city.toLowerCase()
      ) {
        return false;
      }

      if (filter.category !== undefined && row.category !== filter.category) {
        return false;
      }

      if (filter.from !== undefined && row.startsAt.getTime() < filter.from.getTime()) {
        return false;
      }

      if (filter.to !== undefined && row.startsAt.getTime() > filter.to.getTime()) {
        return false;
      }

      if (filter.minPrice !== undefined && row.pricePaise < filter.minPrice) {
        return false;
      }

      if (filter.maxPrice !== undefined && row.pricePaise > filter.maxPrice) {
        return false;
      }

      return true;
    });
  }
}
