# Database diagrams

| Context | Chen ER diagram | Relational model |
| --- | --- | --- |
| ApplicationDbContext | [ER](ApplicationDbContext.ER.puml) | [Relational](ApplicationDbContext.Relational.puml) |
| ApplicationIdentityDbContext | [ER](ApplicationIdentityDbContext.ER.puml) | [Relational](ApplicationIdentityDbContext.Relational.puml) |

The diagrams reflect the entity classes, fluent configurations, and checked-in EF Core model snapshots. They document the mapped schema, rather than inspecting a running database. ApplicationDbContext includes 16 tables, 141 columns, and 16 foreign keys; ApplicationIdentityDbContext includes 7 tables, 40 columns, and 6 foreign keys. EF migration bookkeeping tables are omitted.

## Chen ER notation

The ER files use native PlantUML Chen notation: green rectangles for entities, ovals for attributes, underlined primary-key attributes, and diamonds for relationships. All mapped scalar attributes are included, including foreign-key columns, to make comparison with the relational models straightforward. Multiple underlined attributes on one entity form its composite primary key.

Relationship labels show maximum cardinality (1 or N). A double line at a dependent entity means every dependent must participate; a single line means participation is optional. Parent entities can have no dependents. For example, every report belongs to exactly one exam, while an exam can have zero or one report. Every calendar connection belongs to exactly one doctor, while a doctor can have zero or one connection because DoctorId has a unique index.

The application does not map composite, multivalued, or derived scalar attributes. Address and PhoneNumber therefore remain ordinary single ovals; no derived Age attribute is added. Attribute nullability and SQL types are detailed in the relational files.

## Relational notation

- PK: primary key; multiple PK columns form one composite key.
- FK: database-enforced foreign key.
- UK: single-column unique index. PostgreSQL's default unique-index behavior permits multiple NULL values.
- A leading `*` means NOT NULL; an unmarked column permits NULL.
- IdentityRef: logical user reference to AspNetUsers.Id in the separate Identity database; no database foreign key is configured.
- LogicalRef: stored identifier without a configured foreign key. This applies to AppointmentCalendarSync.ConnectionId.
- Concurrency: EF optimistic concurrency token.

Crow's foot endpoints express minimum and maximum cardinality, including optional relationships. Foreign-key connectors show the configured delete behavior. PostgreSQL type names are abbreviated: `varchar(n)`, `timestamptz`, and `time` represent character varying, timestamp with time zone, and time without time zone. Enums use their mapped storage types: exam enums are varchar(32); other mapped enums are integers.

RadiologyScans is included even though it has no DbSet property: EF discovers it through Patient.Scans. Identity includes all inherited ASP.NET Identity tables and ApplicationUser's custom fields. BaseEntity is not a separate table. Unique constraints, rather than navigation-property shape alone, determine the displayed maximum cardinality.

## Rendering

Use a recent PlantUML release that supports `@startchen` (older bundled editor versions may need updating). From this directory, with PlantUML and its layout dependencies installed:

```powershell
java -jar path/to/plantuml.jar -tsvg *.puml
```

SVG is recommended because the complete application ER diagram has many attribute ovals and requires zooming. Each file is standalone and can also be opened in a PlantUML editor.

Syntax references: [Chen ER diagrams](https://plantuml.com/er-diagram) and [relational / information engineering diagrams](https://plantuml.com/ie-diagram).
