export type MyPerson = {
  personId: string;
  firstName: string;
  lastName: string;
  contactEmail: string;
};

export type EnsureMyPersonInput = {
  firstName: string;
  lastName: string;
};

export type MyPersonContext = { person: MyPerson | null; accountEmail: string | null };

export type EnsureMyPersonResult = {
  outcome: "created" | "existing";
  person: MyPerson;
};
