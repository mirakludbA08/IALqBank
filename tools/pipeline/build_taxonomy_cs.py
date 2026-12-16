"""Write the Computer Science topic list into data/cs.json (and, with --spec, the working copies the
classifiers and build_bank.py read).

Usage: python -E build_taxonomy_cs.py [--spec <spec folder>]

Computer Science on the site is Cambridge International AS & A Level Computer Science (CAIE): the
current syllabus 9618 (first examined 2021) and the one before it, 9608 (2015 to 2021). The topic
list is the 9618 syllabus content: sections 1 to 20, each with numbered sub-sections (1.1 Data
representation, ...). A question is filed under one sub-section, code "CS" + its number (CS1.1), so
the bank's tree is Paper > section > sub-section. 9608 questions go under the closest 9618
sub-section. The list is written here, not read from the syllabus PDF: the titles are the
syllabus's, the notes after each are a short reminder of what it covers for the classifiers.

The four "units" are the four papers: Paper 1 Theory Fundamentals (sections 1 to 8), Paper 2
Fundamental Problem-solving and Programming Skills (9 to 12), Paper 3 Advanced Theory (13 to 18;
it also examines 19 and 20) and Paper 4 Practical (19 and 20).

Writes data/cs.json: {"subject", "count", "taxonomy", "items"}. Items already in the file are kept
(the CS questions are in the extra bank, so the site's own list is normally empty).
"""
import json
import os
import sys

SITE = os.environ.get("IALQ_SITE") or os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
UNITS = {
    1: "Theory Fundamentals",
    2: "Fundamental Problem-solving and Programming Skills",
    3: "Advanced Theory",
    4: "Practical: Further Problem-solving and Programming",
}
# (unit, section number, section title, [(sub-section, title, what it covers)])
SECTIONS = [
    (1, 1, "Information representation", [
        ("1.1", "Data representation", "binary, denary, hexadecimal, BCD, binary prefixes (kibi, mebi), two's complement, binary addition and subtraction, overflow, character sets (ASCII, Unicode)"),
        ("1.2", "Multimedia", "bitmap images (pixels, resolution, colour depth, file size), vector graphics (drawing objects, properties, drawing list), sound (sampling rate, sampling resolution)"),
        ("1.3", "Compression", "lossy and lossless compression, run-length encoding, compression of text, images and sound"),
    ]),
    (1, 2, "Communication", [
        ("2.1", "Networks including the internet", "LAN and WAN, client-server and peer-to-peer, thin and thick clients, topologies (bus, star, mesh, hybrid), cloud computing, wired and wireless, hardware (switch, router, NIC, WAP), Ethernet and CSMA/CD, bit streaming, the internet and the World Wide Web, IP addresses (IPv4, IPv6, subnetting, public and private, static and dynamic), URL and DNS"),
    ]),
    (1, 3, "Hardware", [
        ("3.1", "Computers and their components", "input, output and storage devices and how they work (laser printer, 3D printer, microphone, speakers, magnetic, solid state and optical storage, touchscreen, virtual reality headset), RAM and ROM (SRAM, DRAM, PROM, EPROM, EEPROM), buffers, embedded systems, sensors and actuators in monitoring and control systems, feedback"),
        ("3.2", "Logic gates and logic circuits", "NOT, AND, OR, NAND, NOR, XOR gates, truth tables, logic circuits and logic expressions from a problem statement"),
    ]),
    (1, 4, "Processor fundamentals", [
        ("4.1", "Central Processing Unit (CPU) architecture", "Von Neumann model and stored program concept, registers (PC, MAR, MDR, ACC, IX, CIR, status register), ALU, control unit, system clock, IAS, address, data and control buses, performance factors (cores, clock speed, cache, bus width), ports (USB, HDMI, VGA), fetch-execute cycle in register transfer notation, interrupts"),
        ("4.2", "Assembly language", "assembly language and machine code, two-pass assembler, symbol table, instruction groups, addressing modes (immediate, direct, indirect, indexed, relative), tracing an assembly language program"),
        ("4.3", "Bit manipulation", "logical, arithmetic and cyclic shifts, bit masking with AND, OR and XOR, testing and setting bits in monitoring and control"),
    ]),
    (1, 5, "System software", [
        ("5.1", "Operating systems", "why a computer needs an operating system, its key management tasks (memory, file, security, hardware, process management), utility software (disk formatter, defragmenter, virus checker, backup, file compression), program libraries and dynamic link libraries (DLL)"),
        ("5.2", "Language translators", "assembler, compiler and interpreter and their benefits and drawbacks, partly compiled and partly interpreted languages, features of an integrated development environment (IDE)"),
    ]),
    (1, 6, "Security, privacy and data integrity", [
        ("6.1", "Data security", "security, privacy and integrity of data, threats (malware, hackers, phishing, pharming), security measures (user accounts, passwords, authentication, digital signatures, firewall, anti-virus and anti-spyware, encryption, access rights)"),
        ("6.2", "Data integrity", "data validation (range, format, length, presence, existence, limit check, check digit) and verification (visual check, double entry, parity check including parity block, checksum)"),
    ]),
    (1, 7, "Ethics and ownership", [
        ("7.1", "Ethics and ownership", "professional ethical bodies (BCS, IEEE) and codes of conduct, copyright legislation, software licensing (Free Software Foundation, Open Source Initiative, shareware, commercial), artificial intelligence and its social, economic and environmental impact"),
    ]),
    (1, 8, "Databases", [
        ("8.1", "Database concepts", "limitations of a file-based approach, relational database terms (entity, table, record, field, tuple, attribute, primary, candidate, secondary and foreign key, relationship, referential integrity, indexing), entity-relationship (E-R) diagrams, normalisation to 1NF, 2NF and 3NF"),
        ("8.2", "Database Management Systems (DBMS)", "features of a DBMS that address file-based limitations, data management (data dictionary, data modelling, logical schema), security, query processor, developer interface"),
        ("8.3", "Data Definition Language (DDL) and Data Manipulation Language (DML)", "SQL to create and alter tables and keys (CREATE DATABASE, CREATE TABLE, ALTER TABLE, PRIMARY KEY, FOREIGN KEY), SQL queries and data maintenance (SELECT, FROM, WHERE, ORDER BY, GROUP BY, INNER JOIN, SUM, COUNT, AVG, INSERT INTO, DELETE FROM, UPDATE)"),
    ]),
    (2, 9, "Algorithm design and problem-solving", [
        ("9.1", "Computational thinking skills", "abstraction and decomposition of a problem into sub-problems"),
        ("9.2", "Algorithms", "identifying inputs, processes and outputs, writing an algorithm as structured English, a flowchart or pseudocode, identifier tables, stepwise refinement, sequence, selection and iteration, logic statements, describing or completing a given algorithm"),
    ]),
    (2, 10, "Data types and structures", [
        ("10.1", "Data types and records", "choosing data types (INTEGER, REAL, CHAR, STRING, BOOLEAN, DATE), record structures (composite data type)"),
        ("10.2", "Arrays", "1D and 2D arrays, lower and upper bound, index, linear search and bubble sort on an array, pseudocode that reads and writes array elements"),
        ("10.3", "Files", "text files: open (read, write, append), read a line, write a line, close, end of file"),
        ("10.4", "Introduction to Abstract Data Types (ADT)", "stack, queue and linked list: what each is, how items are added and removed, implementing them with arrays and pointers"),
    ]),
    (2, 11, "Programming", [
        ("11.1", "Programming basics", "declaring and assigning variables and constants, input and output, arithmetic operators, built-in functions and library routines, string handling functions"),
        ("11.2", "Constructs", "IF and CASE statements, count-controlled, post-condition and pre-condition loops, choosing a loop for a problem"),
        ("11.3", "Structured programming", "procedures and functions, parameters by value and by reference, return values, header, argument, writing pseudocode or program code for a module from a specification"),
    ]),
    (2, 12, "Software development", [
        ("12.1", "Program development life cycle", "stages (analysis, design, coding, testing, maintenance), waterfall, iterative and rapid application development (RAD) models and their benefits and drawbacks"),
        ("12.2", "Program design", "structure charts (module hierarchy, parameters, selection, iteration), state-transition diagrams and tables"),
        ("12.3", "Program testing and maintenance", "syntax, logic and run-time errors, testing methods (dry run, walkthrough, white-box, black-box, integration, alpha, beta, acceptance, stub testing), test plans and test data (normal, abnormal, extreme/boundary), trace tables, perfective, adaptive and corrective maintenance"),
    ]),
    (3, 13, "Data representation", [
        ("13.1", "User-defined data types", "non-composite types (enumerated, pointer) and composite types (set, record, class/object), defining and using them in pseudocode"),
        ("13.2", "File organisation and access", "serial, sequential (key field) and random (record key) file organisation, sequential and direct access, hashing algorithms and collisions"),
        ("13.3", "Floating-point numbers, representation and manipulation", "mantissa and exponent in binary floating-point, converting to and from denary, normalisation, precision and range, rounding errors, overflow and underflow"),
    ]),
    (3, 14, "Communication and internet technologies", [
        ("14.1", "Protocols", "why protocols are needed, the TCP/IP protocol suite as a stack (application, transport, internet, link layers), HTTP, FTP, POP3, IMAP, SMTP, BitTorrent"),
        ("14.2", "Circuit switching, packet switching", "circuit switching and packet switching: how each works, benefits and drawbacks, the function of a router in packet switching"),
    ]),
    (3, 15, "Hardware and virtual machines", [
        ("15.1", "Processors, parallel processing and virtual machines", "RISC and CISC processors, pipelining and registers in RISC, interrupt handling, the four computer architectures (SISD, SIMD, MISD, MIMD), massively parallel computers, virtual machines and their benefits and limitations"),
        ("15.2", "Boolean algebra and logic circuits", "half adder and full adder, flip-flops (SR, JK) and their truth tables, Boolean algebra and De Morgan's laws, Karnaugh maps to simplify a logic expression"),
    ]),
    (3, 16, "System software", [
        ("16.1", "Purposes of an Operating System (OS)", "how an OS maximises use of resources, the user interface hiding hardware complexity, process states (running, ready, blocked) and process management, scheduling routines (round robin, shortest job first, first come first served, shortest remaining time), paging, segmentation and virtual memory, disk thrashing"),
        ("16.2", "Translation software", "how an interpreter executes a program, the stages of compilation (lexical analysis, syntax analysis, code generation, optimisation), grammar in syntax diagrams and Backus-Naur Form (BNF), Reverse Polish Notation (RPN) and evaluating it with a stack"),
    ]),
    (3, 17, "Security", [
        ("17.1", "Encryption, encryption protocols and digital certificates", "symmetric and asymmetric encryption, public and private keys, plain text and cipher text, quantum cryptography, SSL/TLS and where it is used, digital certificates and how one is acquired, digital signatures and how one is produced"),
    ]),
    (3, 18, "Artificial Intelligence (AI)", [
        ("18.1", "Artificial Intelligence (AI)", "graphs in AI, Dijkstra's and A* shortest path algorithms, machine learning (supervised, unsupervised, reinforcement) and deep learning, artificial neural networks, back propagation of errors and regression"),
    ]),
    (4, 19, "Computational thinking and problem-solving", [
        ("19.1", "Algorithms", "linear and binary search, insertion sort and bubble sort, abstract data types (stack, queue, linked list, dictionary, binary tree) and their algorithms (find, insert, delete), graphs, implementing an ADT from another ADT, comparing algorithms (Big O notation for time and space)"),
        ("19.2", "Recursion", "essential features of recursion, tracing and writing recursive algorithms, how a compiler uses a stack for recursion (unwinding), when recursion is beneficial"),
    ]),
    (4, 20, "Further programming", [
        ("20.1", "Programming paradigms", "low-level programming (addressing modes), imperative (procedural) programming, object-oriented programming (classes, objects, properties, methods, inheritance, polymorphism, containment/aggregation, encapsulation, getters and setters, instances), declarative programming (facts, rules, goals/queries in Prolog-style)"),
        ("20.2", "File processing and exception handling", "program code to open, read, write and close serial, sequential and random files of records, exceptions and exception handling (try/except)"),
    ]),
]


def taxonomy():
    out = []
    for unit, num, title, subs in SECTIONS:
        for code, name, covers in subs:
            out.append({"code": "CS" + code, "unit": unit, "unit_name": UNITS[unit],
                        "topic": "Section %d: %s" % (num, title), "text": name, "covers": covers})
    return out


def main():
    tax = taxonomy()
    path = os.path.join(SITE, "data", "cs.json")
    items = []
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            items = json.load(f).get("items", [])
    site_tax = [{k: v for k, v in e.items() if k != "covers"} for e in tax]
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"subject": "cs", "count": len(items), "taxonomy": site_tax, "items": items},
                  f, ensure_ascii=False, separators=(",", ":"))
    print("cs: %d sections, %d sub-sections | items kept: %d" % (len(SECTIONS), len(tax), len(items)))
    if "--spec" in sys.argv:
        spec = sys.argv[sys.argv.index("--spec") + 1]
        os.makedirs(spec, exist_ok=True)
        with open(os.path.join(spec, "cs-taxonomy.json"), "w", encoding="utf-8") as f:
            json.dump(site_tax, f, ensure_ascii=False, indent=0)
        lines, last = [], None
        for e in tax:
            head = "Paper %d %s | %s" % (e["unit"], e["unit_name"], e["topic"])
            if head != last:
                lines.append("\n## " + head)
                last = head
            lines.append("%s  %s: %s" % (e["code"], e["text"], e["covers"]))
        with open(os.path.join(spec, "cs-taxonomy.txt"), "w", encoding="utf-8") as f:
            f.write("\n".join(lines).strip() + "\n")
        print("spec copies written to", spec)


if __name__ == "__main__":
    main()
