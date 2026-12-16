/* IAL Prep — the site map: each subject's question-bank Units, notes pages, past papers and
   study report. The top navigation bar (js/nav.js) builds its menus from this list, and each
   subject's notes config (js/notes-<subject>.js) takes its pages from it, so a page added here
   appears in the menus, the notes sidebar and the prev/next links. Load it before both.

   bank: the menu columns for the question bank. Each Unit is [key, name, level]; the key is the
   Unit as the question bank's topic tree names it ("Unit 1 ...", "Unit P1 ...").
   notes: [{ level, unit, code, name, pages: [[file, title, blurb], ...] }], as js/script.js reads it. */
window.IALQB_SITE = {
  physics: {
    label: 'Physics',
    code: 'WPH11',
    notesHome: 'pages/index.html',
    notesDir: 'pages/',
    report: 'reports/Physics%20-%20Exam%20Study%20Report.md',
    paperYears: '2019 to 2026',   // the sessions on the past papers page
    bank: [
      { name: 'Question bank', units: [
        ['1', 'Mechanics and Materials', 'AS'],
        ['2', 'Waves and Electricity', 'AS'],
        ['3', 'Practical Skills in Physics I', 'AS'],
        ['4', 'Further Mechanics, Fields and Particles', 'A2'],
        ['5', 'Thermodynamics, Radiation, Oscillations and Cosmology', 'A2'],
        ['6', 'Practical Skills in Physics II', 'A2']
      ] }
    ],
    notes: [
      {
        level: 'AS', unit: 'Unit 1', code: 'WPH11', name: 'Mechanics & Materials',
        pages: [
          ['Motion.html', 'Motion', 'SUVAT, motion graphs, vectors and projectiles'],
          ['Forces_Momentum.html', 'Forces & Momentum', "Newton's laws, free-body diagrams, momentum in 1D"],
          ['Moments.html', 'Moments', 'Moments, centre of gravity, equilibrium'],
          ['Energy.html', 'Energy', 'Work, kinetic & potential energy, power, efficiency'],
          ['Density_Upthrust_VisDrag.html', 'Density, Upthrust & Viscous Drag', "Archimedes, Stokes' law, terminal velocity"],
          ['Stretching_Materials.html', 'Stretching Materials', "Hooke's law, stress, strain, Young modulus"]
        ]
      },
      {
        level: 'AS', unit: 'Unit 2', code: 'WPH12', name: 'Waves & Electricity',
        pages: [
          ['Waves.html', 'Progressive Waves', 'Transverse & longitudinal waves, v = fλ, intensity, pulse-echo'],
          ['Superposition_Stationary_Waves.html', 'Superposition & Stationary Waves', 'Phase, path difference, interference, standing waves'],
          ['Refraction_Diffraction_Polarisation.html', 'Refraction, Diffraction & Polarisation', "Snell's law, TIR, gratings, polarisation"],
          ['Particle_Nature_Light.html', 'Particle Nature of Light', 'Photons, photoelectric effect, energy levels, de Broglie'],
          ['Current_Resistance.html', 'Current, P.D. & Resistance', 'I = nqvA, resistivity, I–V graphs, power'],
          ['DC_Circuits.html', 'Circuits, Potential Dividers & E.M.F.', 'Series & parallel, potential dividers, internal resistance']
        ]
      },
      {
        level: 'A2', unit: 'Unit 4', code: 'WPH14', name: 'Further Mechanics, Fields & Particles',
        pages: [
          ['Further_Momentum.html', 'Impulse & 2D Collisions', 'Impulse, 2D momentum, elastic & inelastic collisions'],
          ['Circular_Motion.html', 'Circular Motion', 'Radians, angular velocity, centripetal force'],
          ['Electric_Fields.html', 'Electric Fields', "Coulomb's law, field strength, potential"],
          ['Capacitors.html', 'Capacitors', 'Capacitance, energy stored, RC charge & discharge'],
          ['Magnetic_Fields_Induction.html', 'Magnetic Fields & Induction', "F = BIl, F = Bqv, Faraday's & Lenz's laws"],
          ['Nuclear_Particle_Physics.html', 'Nuclear & Particle Physics', 'Alpha scattering, accelerators, quarks & leptons']
        ]
      },
      {
        level: 'A2', unit: 'Unit 5', code: 'WPH15', name: 'Thermodynamics, Radiation, Oscillations & Cosmology',
        pages: [
          ['Thermodynamics.html', 'Thermodynamics', 'Heat capacity, latent heat, ideal gases, kinetic theory'],
          ['Nuclear_Decay.html', 'Nuclear Decay', 'Binding energy, α β γ, half-life, exponential decay'],
          ['Oscillations.html', 'Oscillations', 'Simple harmonic motion, damping, resonance'],
          ['Gravitational_Fields.html', 'Gravitational Fields', 'Newton\'s law of gravitation, potential, orbits'],
          ['Astrophysics_Cosmology.html', 'Astrophysics & Cosmology', 'Stars, HR diagram, distances, redshift, Hubble']
        ]
      },
      {
        level: 'AS + A2', unit: 'Units 3 & 6', code: 'WPH13 / WPH16', name: 'Practical Skills',
        pages: [
          ['Practical_Skills.html', 'Practical Skills & Uncertainties', 'Uncertainties, graphs, log plots, all 16 core practicals']
        ]
      }
    ]
  },

  chemistry: {
    label: 'Chemistry',
    code: 'WCH11',
    notesHome: 'notes/chemistry/index.html',
    notesDir: 'notes/chemistry/',
    report: 'reports/Chemistry%20-%20Exam%20Study%20Report.md',
    paperYears: '2019 to 2026',   // the sessions on the past papers page
    bank: [
      { name: 'Question bank', units: [
        ['1', 'Structure, Bonding and Introduction to Organic Chemistry', 'AS'],
        ['2', 'Energetics, Group Chemistry, Halogenoalkanes and Analytical Techniques', 'AS'],
        ['3', 'Practical Skills in Chemistry I', 'AS'],
        ['4', 'Rates, Equilibria and Further Organic Chemistry', 'A2'],
        ['5', 'Transition Metals and Organic Nitrogen Chemistry', 'A2'],
        ['6', 'Practical Skills in Chemistry II', 'A2']
      ] }
    ],
    notes: [
      {
        level: 'AS', unit: 'Unit 1', code: 'WCH11', name: 'Structure, Bonding and Introduction to Organic Chemistry',
        pages: [
          ['01-formulae-equations.html', 'Formulae, equations and amounts of substance', 'Moles, concentrations, gas volumes, yield, atom economy'],
          ['02-atomic-structure.html', 'Atomic structure and the periodic table', 'Mass spectrometry, electron configurations, ionisation energies'],
          ['03-bonding-structure.html', 'Bonding and structure', 'Ionic, covalent and metallic bonding, shapes of molecules'],
          ['04-organic-alkanes.html', 'Introductory organic chemistry and alkanes', 'Naming, isomerism, fuels, free-radical substitution'],
          ['05-alkenes.html', 'Alkenes', 'Electrophilic addition, polymers, tests for alkenes']
        ]
      },
      {
        level: 'AS', unit: 'Unit 2', code: 'WCH12', name: 'Energetics, Group Chemistry, Halogenoalkanes and Alcohols',
        pages: [
          ['06-energetics.html', 'Energetics', 'Enthalpy changes, calorimetry, Hess cycles, bond enthalpies'],
          ['07-intermolecular-forces.html', 'Intermolecular forces', 'London forces, dipoles, hydrogen bonding, solubility'],
          ['08-redox-groups.html', 'Redox chemistry and groups 1, 2 and 7', 'Oxidation numbers, group 2 trends, halogens and halides'],
          ['09-kinetics-equilibria-intro.html', 'Introduction to kinetics and equilibria', 'Collision theory, Maxwell–Boltzmann, Le Chatelier'],
          ['10-halogenoalkanes-alcohols.html', 'Halogenoalkanes, alcohols and spectra', 'Substitution, elimination, oxidation, IR and mass spectra']
        ]
      },
      {
        level: 'A2', unit: 'Unit 4', code: 'WCH14', name: 'Rates, Equilibria and Further Organic Chemistry',
        pages: [
          ['11-kinetics.html', 'Kinetics', 'Rate equations, orders, mechanisms, activation energy'],
          ['12-entropy-energetics.html', 'Entropy and energetics', 'Lattice energy, Born–Haber cycles, entropy, Gibbs energy'],
          ['13-chemical-equilibria.html', 'Chemical equilibria', 'Kc, Kp, effect of conditions on K'],
          ['14-acid-base.html', 'Acid-base equilibria', 'pH, Ka, Kw, buffers, titration curves, indicators'],
          ['15-carbonyls-acids-chirality.html', 'Carbonyls, carboxylic acids and chirality', 'Optical isomers, aldehydes, ketones, acids, esters, NMR, chromatography']
        ]
      },
      {
        level: 'A2', unit: 'Unit 5', code: 'WCH15', name: 'Transition Metals and Organic Nitrogen Chemistry',
        pages: [
          ['16-redox-equilibria.html', 'Redox equilibria', 'Electrode potentials, cells, redox titrations, fuel cells'],
          ['17-transition-metals.html', 'Transition metals and their chemistry', 'Complex ions, colour, ligand exchange, catalysis'],
          ['18-arenes.html', 'Arenes', 'Benzene structure, electrophilic substitution, phenol'],
          ['19-organic-nitrogen.html', 'Organic nitrogen compounds', 'Amines, amides, amino acids, proteins, polymers'],
          ['20-organic-synthesis.html', 'Organic synthesis', 'Synthetic routes, Grignard reagents, practical techniques']
        ]
      },
      {
        level: 'AS + A2', unit: 'Units 3 & 6', code: 'WCH13 / WCH16', name: 'Practical Skills',
        pages: [
          ['practical-skills.html', 'Core practicals and skills', 'Every core practical, techniques, errors and uncertainties']
        ]
      }
    ]
  },

  biology: {
    label: 'Biology',
    code: 'WBI11',
    notesHome: 'notes/biology/index.html',
    notesDir: 'notes/biology/',
    report: 'reports/Biology%20-%20Exam%20Study%20Report.md',
    paperYears: '2019 to 2026',   // the sessions on the past papers page
    bank: [
      { name: 'Question bank', units: [
        ['1', 'Molecules, Diet, Transport and Health', 'AS'],
        ['2', 'Cells, Development, Biodiversity and Conservation', 'AS'],
        ['3', 'Practical Skills in Biology I', 'AS'],
        ['4', 'Energy, Environment, Microbiology and Immunity', 'A2'],
        ['5', 'Respiration, Internal Environment, Coordination and Gene Technology', 'A2'],
        ['6', 'Practical Skills in Biology II', 'A2']
      ] }
    ],
    notes: [
      {
        level: 'AS', unit: 'Unit 1', code: 'WBI11', name: 'Molecules, Diet, Transport and Health',
        pages: [
          ['1a-chemistry-for-biologists.html', 'Chemistry for biologists', 'Water, carbohydrates, lipids'],
          ['1b-mammalian-transport.html', 'Mammalian transport', 'Circulation, the heart, blood vessels, haemoglobin'],
          ['1c-cardiovascular-health.html', 'Cardiovascular health', 'Atherosclerosis, risk factors, diet, treatment'],
          ['2a-membranes-transport.html', 'Membranes and transport', 'Gas exchange, membrane structure, diffusion, osmosis, active transport'],
          ['2b-proteins-dna.html', 'Proteins and DNA', 'Amino acids, protein structure, enzymes, DNA and replication'],
          ['2c-gene-expression.html', 'Gene expression and genetics', 'Transcription, translation, mutation, inheritance, screening']
        ]
      },
      {
        level: 'AS', unit: 'Unit 2', code: 'WBI12', name: 'Cells, Development, Biodiversity and Conservation',
        pages: [
          ['3a-cell-structure.html', 'Cell structure', 'Eukaryotic and prokaryotic cells, organelles, microscopy'],
          ['3b-mitosis-meiosis.html', 'Mitosis, meiosis and reproduction', 'Cell cycle, meiosis, gametes, fertilisation'],
          ['3c-development-organisms.html', 'Development of organisms', 'Stem cells, differentiation, gene expression, phenotype'],
          ['4a-plant-structure.html', 'Plant structure and function', 'Plant cells, starch and cellulose, xylem, phloem, plant drugs'],
          ['4bc-classification-biodiversity.html', 'Classification, biodiversity and conservation', 'Biodiversity, adaptation, classification, conservation']
        ]
      },
      {
        level: 'A2', unit: 'Unit 4', code: 'WBI14', name: 'Energy, Environment, Microbiology and Immunity',
        pages: [
          ['5a-photosynthesis.html', 'Photosynthesis', 'Light-dependent and light-independent reactions'],
          ['5bc-ecology-climate.html', 'Ecology, environment and climate change', 'Energy flow, ecosystems, climate change, evolution'],
          ['6ab-microbiology-immunity.html', 'Microbiology and immunity', 'Microbial techniques, pathogens, immunity, antibiotics'],
          ['6c-decomposition-forensics.html', 'Decomposition and forensics', 'Time of death, decomposition, DNA profiling']
        ]
      },
      {
        level: 'A2', unit: 'Unit 5', code: 'WBI15', name: 'Respiration, Internal Environment, Coordination and Gene Technology',
        pages: [
          ['7a-cellular-respiration.html', 'Cellular respiration', 'Glycolysis, link reaction, Krebs cycle, oxidative phosphorylation'],
          ['7b-muscles-heart.html', 'Muscles, movement and the heart', 'Sliding filament theory, cardiac cycle, ECGs'],
          ['7c-internal-environment.html', 'Control of the internal environment', 'Homeostasis, ventilation, thermoregulation, the kidney'],
          ['8ab-nervous-coordination.html', 'Nervous system and coordination', 'Neurones, synapses, receptors, the brain, plant responses'],
          ['8c-gene-technology.html', 'Gene technology', 'Recombinant DNA, PCR, genetic modification']
        ]
      },
      {
        level: 'AS + A2', unit: 'Units 3 & 6', code: 'WBI13 / WBI16', name: 'Practical Skills',
        pages: [
          ['practical-skills.html', 'Core practicals and skills', 'Every core practical, variables, data handling, statistics']
        ]
      }
    ]
  },

  maths: {
    label: 'Maths',
    code: 'WMA11',
    notesHome: 'notes/maths/index.html',
    notesDir: 'notes/maths/',
    report: 'reports/Maths%20-%20Exam%20Study%20Report.md',
    paperYears: '2014 to 2026',   // the sessions on the past papers page
    bank: [
      { name: 'Pure', units: [['P1', 'Pure Mathematics 1'], ['P2', 'Pure Mathematics 2'], ['P3', 'Pure Mathematics 3'], ['P4', 'Pure Mathematics 4']] },
      { name: 'Further Pure', units: [['FP1', 'Further Pure Mathematics 1'], ['FP2', 'Further Pure Mathematics 2'], ['FP3', 'Further Pure Mathematics 3']] },
      { name: 'Mechanics', units: [['M1', 'Mechanics 1'], ['M2', 'Mechanics 2'], ['M3', 'Mechanics 3']] },
      { name: 'Statistics', units: [['S1', 'Statistics 1'], ['S2', 'Statistics 2'], ['S3', 'Statistics 3']] },
      { name: 'Decision', units: [['D1', 'Decision Mathematics 1']] }
    ],
    notes: [
      {
        level: "AS", unit: "Unit P1", code: "WMA11", name: "Pure Mathematics 1",
        pages: [
          ["p1-1-algebra-functions.html", "Topic 1: Algebra and functions", "Laws of indices, Surds, Quadratic functions and their graphs, …"],
          ["p1-2-coordinate-geometry-x-y.html", "Topic 2: Coordinate geometry in the (x, y) plane", "Equations of straight lines, Parallel and perpendicular lines"],
          ["p1-3-trigonometry.html", "Topic 3: Trigonometry", "The sine rule, cosine rule and area of a triangle, Radians, arc length and sector area, Graphs of sine…"],
          ["p1-4-differentiation.html", "Topic 4: Differentiation", "The derivative as a gradient and a rate of change, Differentiating powers of x, Tangents and normals"],
          ["p1-5-integration.html", "Topic 5: Integration", "Integration as the reverse of differentiation, Integrating powers of x"]
        ]
      },
      {
        level: "AS", unit: "Unit P2", code: "WMA12", name: "Pure Mathematics 2",
        pages: [
          ["p2-1-proof.html", "Topic 1: Proof", "The structure of a proof, Proof by exhaustion, Disproof by counterexample"],
          ["p2-2-algebra-functions.html", "Topic 2: Algebra and functions", "Algebraic division, the factor theorem and the remainder theorem"],
          ["p2-3-coordinate-geometry-x-y.html", "Topic 3: Coordinate geometry in the (x, y) plane", "The equation of a circle and circle properties"],
          ["p2-4-sequences-series.html", "Topic 4: Sequences and series", "Sequences from a formula or a recurrence relation, Arithmetic sequences and series, Increasing, decreasing…"],
          ["p2-5-exponentials-logarithms.html", "Topic 5: Exponentials and logarithms", "The graph of y = aˣ, Laws of logarithms, Solving aˣ = b"],
          ["p2-6-trigonometry.html", "Topic 6: Trigonometry", "The identities tan θ = sin θ / cos θ and sin²θ + cos²θ = 1, Solving trigonometric equations in an interval"],
          ["p2-7-differentiation.html", "Topic 7: Differentiation", "Stationary points, maxima and minima, increasing and decreasing functions"],
          ["p2-8-integration.html", "Topic 8: Integration", "Definite integrals, Areas under and between curves, The trapezium rule"]
        ]
      },
      {
        level: "A2", unit: "Unit P3", code: "WMA13", name: "Pure Mathematics 3",
        pages: [
          ["p3-1-algebra-functions.html", "Topic 1: Algebra and functions", "Algebraic fractions and algebraic division, Functions: domain, range, composites and inverses, The modulus…"],
          ["p3-2-trigonometry.html", "Topic 2: Trigonometry", "Sec, cosec, cot and the inverse trig functions, The identities sec²θ = 1 + tan²θ and cosec²θ = 1 + cot²θ…"],
          ["p3-3-exponentials-logarithms.html", "Topic 3: Exponentials and logarithms", "The function eˣ and its graph, The function ln x and solving exponential equations, Using logarithmic…"],
          ["p3-4-differentiation.html", "Topic 4: Differentiation", "Differentiating eᵏˣ, ln kx, sin kx, cos kx and tan kx, The chain, product and quotient rules, Using dy/dx…"],
          ["p3-5-integration.html", "Topic 5: Integration", "Integrating eᵏˣ, 1/x, sin kx and cos kx, Integration by recognising derivatives"],
          ["p3-6-numerical-methods.html", "Topic 6: Numerical methods", "Locating roots by a change of sign, Iteration: solving x = g(x)"]
        ]
      },
      {
        level: "A2", unit: "Unit P4", code: "WMA14", name: "Pure Mathematics 4",
        pages: [
          ["p4-1-proof.html", "Topic 1: Proof", "Proof by contradiction"],
          ["p4-2-algebra-functions.html", "Topic 2: Algebra and functions", "Partial fractions"],
          ["p4-3-coordinate-geometry-x-y.html", "Topic 3: Coordinate geometry in the (x, y) plane", "Parametric equations"],
          ["p4-4-binomial-expansion.html", "Topic 4: Binomial expansion", "The binomial series for any rational n"],
          ["p4-5-differentiation.html", "Topic 5: Differentiation", "Implicit and parametric differentiation, Forming differential equations and connected rates of change"],
          ["p4-6-integration.html", "Topic 6: Integration", "Volumes of revolution, Integration by substitution and by parts, Integration using partial fractions, …"],
          ["p4-7-vectors.html", "Topic 7: Vectors", "Vectors in two and three dimensions, Magnitude of a vector, Adding vectors and multiplying by scalars, …"]
        ]
      },
      {
        level: "AS", unit: "Unit FP1", code: "WFM01", name: "Further Pure Mathematics 1",
        pages: [
          ["fp1-1-complex-numbers.html", "Topic 1: Complex numbers", "Complex numbers: a + ib and modulus–argument form, Adding, multiplying and dividing complex numbers, The…"],
          ["fp1-2-roots-quadratic-equations.html", "Topic 2: Roots of quadratic equations", "Sum and product of roots, Expressions in α + β and αβ, Forming quadratics with new roots"],
          ["fp1-3-numerical-solution-equations.html", "Topic 3: Numerical solution of equations", "Interval bisection, linear interpolation and Newton–Raphson"],
          ["fp1-4-coordinate-systems.html", "Topic 4: Coordinate systems", "The parabola and the rectangular hyperbola, Parametric forms, The focus–directrix property of the parabola, …"],
          ["fp1-5-matrix-algebra.html", "Topic 5: Matrix algebra", "Adding and subtracting matrices, Multiplying a matrix by a scalar, Matrix multiplication, …"],
          ["fp1-6-transformations-using-matrices.html", "Topic 6: Transformations using matrices", "Linear transformations and their matrices, Standard transformation matrices, Combining transformations, …"],
          ["fp1-7-series.html", "Topic 7: Series", "Sums of simple finite series"],
          ["fp1-8-proof.html", "Topic 8: Proof", "Proof by mathematical induction"]
        ]
      },
      {
        level: "A2", unit: "Unit FP2", code: "WFM02", name: "Further Pure Mathematics 2",
        pages: [
          ["fp2-1-inequalities.html", "Topic 1: Inequalities", "Algebraic inequalities, including the modulus"],
          ["fp2-2-series.html", "Topic 2: Series", "The method of differences"],
          ["fp2-3-further-complex-numbers.html", "Topic 3: Further complex numbers", "Euler's relation, De Moivre's theorem: identities and roots, Loci and regions in the Argand diagram, …"],
          ["fp2-4-first-order-differential-equations.html", "Topic 4: First order differential equations", "Separable equations and families of solution curves, First-order linear equations: the integrating factor…"],
          ["fp2-5-second-order-differential-equations.html", "Topic 5: Second order differential equations", "Linear second-order equations with constant coefficients, Second-order equations reduced by a given…"],
          ["fp2-6-maclaurin-taylor-series.html", "Topic 6: Maclaurin and Taylor series", "Third and higher derivatives, Maclaurin series, Taylor series, …"],
          ["fp2-7-polar-coordinates.html", "Topic 7: Polar coordinates", "Polar curves, areas and tangents"]
        ]
      },
      {
        level: "A2", unit: "Unit FP3", code: "WFM03", name: "Further Pure Mathematics 3",
        pages: [
          ["fp3-1-hyperbolic-functions.html", "Topic 1: Hyperbolic functions", "The hyperbolic functions, their graphs and identities, Inverse hyperbolic functions and their logarithmic…"],
          ["fp3-2-further-coordinate-systems.html", "Topic 2: Further coordinate systems", "The ellipse and hyperbola: Cartesian and parametric equations, Focus–directrix properties and…"],
          ["fp3-3-differentiation.html", "Topic 3: Differentiation", "Differentiating hyperbolic functions, Differentiating inverse trigonometric and hyperbolic functions"],
          ["fp3-4-integration.html", "Topic 4: Integration", "Integrating hyperbolic functions, Integrating inverse trigonometric and hyperbolic functions, Hyperbolic…"],
          ["fp3-5-vectors.html", "Topic 5: Vectors", "The vector product and the triple scalar product, Lines and planes: points, distances and intersections…"],
          ["fp3-6-further-matrix-algebra.html", "Topic 6: Further matrix algebra", "Linear transformations in two and three dimensions, Combining transformations, The transpose, …"]
        ]
      },
      {
        level: "AS", unit: "Unit M1", code: "WME01", name: "Mechanics 1",
        pages: [
          ["m1-1-mathematical-models-mechanics.html", "Topic 1: Mathematical models in mechanics", "Modelling assumptions"],
          ["m1-2-vectors-mechanics.html", "Topic 2: Vectors in mechanics", "Magnitude, direction and resultants, Vectors for displacement, velocity, acceleration and force"],
          ["m1-3-kinematics-particle-moving-straight.html", "Topic 3: Kinematics of a particle moving in a straight line", "Motion with constant acceleration, and motion graphs"],
          ["m1-4-dynamics-particle-moving-straight.html", "Topic 4: Dynamics of a particle moving in a straight line or plane", "Forces and Newton's laws of motion, Connected particles, Momentum and impulse, …"],
          ["m1-5-statics-particle.html", "Topic 5: Statics of a particle", "Forces as vectors: resolving, Equilibrium of a particle, Friction in equilibrium"],
          ["m1-6-moments.html", "Topic 6: Moments", "Moments and equilibrium of a rigid body"]
        ]
      },
      {
        level: "A2", unit: "Unit M2", code: "WME02", name: "Mechanics 2",
        pages: [
          ["m2-1-kinematics-particle-moving-straight.html", "Topic 1: Kinematics of a particle moving in a straight line or plane", "Motion in a vertical plane with constant acceleration, Projectiles, Velocity and acceleration when…"],
          ["m2-2-centres-mass.html", "Topic 2: Centres of mass", "Centre of mass of particles, Centres of mass of laminas and composite shapes, Equilibrium of a lamina"],
          ["m2-3-work-energy.html", "Topic 3: Work and energy", "Work, energy and power"],
          ["m2-4-collisions.html", "Topic 4: Collisions", "Momentum and impulse as vectors, Direct impact and Newton's law of restitution, Successive impacts"],
          ["m2-5-statics-rigid-bodies.html", "Topic 5: Statics of rigid bodies", "Moment of a force, Equilibrium of rigid bodies"]
        ]
      },
      {
        level: "A2", unit: "Unit M3", code: "WME03", name: "Mechanics 3",
        pages: [
          ["m3-1-further-kinematics.html", "Topic 1: Further kinematics", "Acceleration as a function of displacement or time"],
          ["m3-2-elastic-strings-springs.html", "Topic 2: Elastic strings and springs", "Hooke's law, Elastic potential energy"],
          ["m3-3-further-dynamics.html", "Topic 3: Further dynamics", "Newton's laws with a variable force, Simple harmonic motion, Oscillations on elastic strings and springs"],
          ["m3-4-motion-circle.html", "Topic 4: Motion in a circle", "Angular speed, Radial acceleration, Horizontal circles, …"],
          ["m3-5-statics-rigid-bodies.html", "Topic 5: Statics of rigid bodies", "Centres of mass by integration and of composite bodies, Equilibrium of rigid bodies"]
        ]
      },
      {
        level: "AS", unit: "Unit S1", code: "WST01", name: "Statistics 1",
        pages: [
          ["s1-1-mathematical-models-probability-statistics.html", "Topic 1: Mathematical models in probability and statistics", "Statistical modelling"],
          ["s1-2-representation-summary-data.html", "Topic 2: Representation and summary of data", "Histograms, stem and leaf diagrams and box plots, Measures of location: mean, median, mode, Measures of…"],
          ["s1-3-probability.html", "Topic 3: Probability", "Elementary probability, Sample spaces, exclusive and complementary events, conditional probability…"],
          ["s1-4-correlation-regression.html", "Topic 4: Correlation and regression", "Scatter diagrams and the least squares regression line, Explanatory and response variables; using and…"],
          ["s1-5-discrete-random-variables.html", "Topic 5: Discrete random variables", "Discrete random variables, Probability functions and cumulative distribution functions, Mean and variance…"],
          ["s1-6-normal-distribution.html", "Topic 6: The Normal distribution", "The Normal distribution"]
        ]
      },
      {
        level: "A2", unit: "Unit S2", code: "WST02", name: "Statistics 2",
        pages: [
          ["s2-1-binomial-poisson-distributions.html", "Topic 1: The Binomial and Poisson distributions", "The binomial and Poisson distributions, Mean and variance of the binomial and Poisson distributions, The…"],
          ["s2-2-continuous-random-variables.html", "Topic 2: Continuous random variables", "Continuous random variables, The probability density function and cumulative distribution function, The…"],
          ["s2-3-continuous-distributions.html", "Topic 3: Continuous distributions", "The continuous uniform (rectangular) distribution, The Normal approximation to the binomial and Poisson"],
          ["s2-4-hypothesis-tests.html", "Topic 4: Hypothesis tests", "Populations, censuses and samples, Statistics and sampling distributions, The idea of a hypothesis test, …"]
        ]
      },
      {
        level: "A2", unit: "Unit S3", code: "WST03", name: "Statistics 3",
        pages: [
          ["s3-1-combinations-random-variables.html", "Topic 1: Combinations of random variables", "Linear combinations of independent Normal variables"],
          ["s3-2-sampling.html", "Topic 2: Sampling", "Simple random sampling, Stratified, systematic and quota sampling"],
          ["s3-3-estimation-confidence-intervals-tests.html", "Topic 3: Estimation, confidence intervals and tests", "Estimators, bias and standard error, The distribution of the sample mean, Confidence intervals: the concept, …"],
          ["s3-4-goodness-fit-contingency-tables.html", "Topic 4: Goodness of fit and contingency tables", "Goodness of fit and contingency table tests, Degrees of freedom"],
          ["s3-5-regression-correlation.html", "Topic 5: Regression and correlation", "Spearman's rank correlation coefficient, Testing whether a correlation is zero"]
        ]
      },
      {
        level: "AS", unit: "Unit D1", code: "WDM11", name: "Decision Mathematics 1",
        pages: [
          ["d1-1-algorithms.html", "Topic 1: Algorithms", "Algorithms and flowcharts, Sorting, searching and bin packing"],
          ["d1-2-algorithms-graphs.html", "Topic 2: Algorithms on graphs", "Minimum spanning trees: Prim's and Kruskal's algorithms, Dijkstra's algorithm"],
          ["d1-3-algorithms-graphs-ii.html", "Topic 3: Algorithms on graphs II", "Route inspection (the Chinese postman problem), The travelling salesman problem, Upper and lower bounds…"],
          ["d1-4-critical-path-analysis.html", "Topic 4: Critical path analysis", "Activity networks from a precedence table, Completing a precedence table from a network, The critical path, …"],
          ["d1-5-linear-programming.html", "Topic 5: Linear programming", "Formulating a linear program, Graphical solution: ruler and vertex methods, Integer solutions"]
        ]
      }
    ]
  },

  // IT is Cambridge International AS & A Level Information Technology (CAIE 9626), not Pearson. It
  // has a question bank, past papers, notes (notes/it/) and a study report, but no unit pages (the
  // menu and the past papers page leave out the links that are not named here). Its four "units"
  // are its four papers. Its questions and papers are in the extra bank.
  it: {
    label: 'IT',
    code: '9626',
    board: 'Cambridge',
    // IT is taught to two boards' specifications, kept as two subjects: this one and 'it-edexcel'
    // below. They share one place on the menu and one card on the home page, with a switch between
    // them (js/nav.js, js/landing.js); boardName is what the switch calls each.
    family: 'it',
    boardName: 'Cambridge 9626',
    report: 'reports/IT%20-%20Exam%20Study%20Report.md',
    unitPages: false,
    // notes:it:start (written by tools/notes/build-cs-it-notes.py)
    notesHome: 'notes/it/index.html',
    notesDir: 'notes/it/',
    lab: true,
    notes: [
      {
        level: "AS", unit: "Paper 1", code: "9626/1", name: "Theory",
        pages: [
          ["01-data-processing-and-information.html", "Data processing and information", "data, information, encryption, validation, batch and real-time processing"],
          ["02-hardware-and-software.html", "Hardware and software", "mainframes, system software, utilities, interfaces"],
          ["03-monitoring-and-control.html", "Monitoring and control", "sensors, calibration, actuators, control systems, flowcharts"],
          ["04-algorithms-and-flowcharts.html", "Algorithms and flowcharts", "pseudocode, loops, IF and CASE, flowchart symbols, errors"],
          ["05-esecurity.html", "eSecurity", "personal data, phishing, firewalls, malware, prevention"],
          ["06-the-digital-divide.html", "The digital divide", "digital divide, causes, effects, groups, solutions"],
          ["07-expert-systems.html", "Expert systems", "expert systems, inference engine, knowledge base, chaining"]
        ]
      },
      {
        level: "AS", unit: "Paper 2", code: "9626/2", name: "Practical",
        pages: [
          ["08-spreadsheets.html", "Spreadsheets", "formulas, functions, validation, testing, pivot tables, charts"],
          ["09-modelling.html", "Modelling", "what-if, goal seek, models, simulations, spreadsheets"],
          ["10-database-and-file-concepts.html", "Database and file concepts", "tables, keys, queries, forms, reports, 3NF, file access"],
          ["11-video-and-audio-editing.html", "Video and audio editing", "trimming, transitions, credits, sampling, compression, formats"]
        ]
      },
      {
        level: "A2", unit: "Paper 3", code: "9626/3", name: "Advanced Theory",
        pages: [
          ["12-it-in-society.html", "IT in society", "digital currency, data mining, social media, IT impact, e-learning"],
          ["13-new-and-emerging-technologies.html", "New and emerging technologies", "AI, AR/VR, 3D printing, IoT, blockchain, impacts"],
          ["14-communications-technology.html", "Communications technology", "networks, servers, cloud, protocols, wireless, security, recovery"],
          ["15-project-management.html", "Project management", "project life cycle, PM software, Gantt, PERT, critical path"],
          ["16-system-life-cycle.html", "System life cycle", "analysis, design, testing, changeover, agile, prototyping, maintenance"]
        ]
      },
      {
        level: "A2", unit: "Paper 4", code: "9626/4", name: "Advanced Practical",
        pages: [
          ["17-data-analysis-and-visualisation.html", "Data analysis and visualisation", "cleaning data, combining sources, pivot tables, pivot charts"],
          ["18-mail-merge.html", "Mail merge", "data sources, master documents, fields, rules, conditional text"],
          ["19-graphics-creation.html", "Graphics creation", "layers, colour, vector, bitmap, compression, text on path"],
          ["20-animation.html", "Animation", "key frames, tweening, morphing, masks, animation types"],
          ["21-programming-for-the-web.html", "Programming for the web", "JavaScript, events, innerHTML, operators, loops, timers"]
        ]
      }
    ],
    // notes:it:end
    unitWord: 'Paper',      // its four papers stand where the other subjects have units
    paperYears: '2017 to 2025',   // the sessions on the past papers page
    bank: [
      { name: 'Question bank', units: [
        ['1', 'Theory, topics 1 to 7', 'AS'],
        ['2', 'Practical, topics 8 to 11', 'AS'],
        ['3', 'Advanced Theory, topics 12 to 16', 'A2'],
        ['4', 'Advanced Practical, topics 17 to 21', 'A2']
      ] }
    ]
  },

  // Edexcel IT: Pearson Edexcel International A Level Information Technology (Units 1 to 4, WIT11 to
  // WIT14), the site's IT before Cambridge 9626 joined it. It has a question bank, past papers, notes
  // (notes/it-edexcel/), a study report and planner data, but no unit pages. Its questions, papers and
  // notes PDFs are in the extra bank. On the menu it is the second board of IT, not a subject of its own.
  'it-edexcel': {
    label: 'Edexcel IT',
    short: 'IT',
    code: 'WIT11',
    family: 'it',
    boardName: 'Edexcel IAL',
    report: 'reports/Edexcel%20IT%20-%20Exam%20Study%20Report.md',
    unitPages: false,
    // notes:it-edexcel:start (written by tools/notes/build-cs-it-notes.py)
    notesHome: 'notes/it-edexcel/index.html',
    notesDir: 'notes/it-edexcel/',
    lab: true,
    notes: [
      {
        level: "AS", unit: "Unit 1", code: "WIT11", name: "IT systems, networks and data",
        pages: [
          ["01-hardware-and-software.html", "Hardware and software", "devices, technologies, file sizes, operating systems, licences, updates"],
          ["02-networks.html", "Networks", "network models, protocols, media, components, addressing, security"],
          ["03-the-online-environment.html", "The online environment", "internet, web, scripting, digital footprint, communities, cloud"],
          ["04-it-systems.html", "IT systems", "system design, dataflow diagrams, flowcharts, devices, storage"],
          ["05-data-and-databases.html", "Data and databases", "data, information, relational databases, keys, ER diagrams, SQL"],
          ["06-wider-issues.html", "Wider issues", "environment, law, ethics, smart cities, location awareness"]
        ]
      },
      {
        level: "AS", unit: "Unit 2", code: "WIT12", name: "Web development (HTML, CSS, JavaScript)",
        pages: [
          ["07-understanding-the-functionality-of-html.html", "Understanding the functionality of HTML", "HTML structure, text, lists, links, images, tables, forms, media"],
          ["08-understanding-the-functionality-of-css.html", "Understanding the functionality of CSS", "CSS selectors, box model, colours, positioning, responsive design, animations"],
          ["09-understanding-the-functions-of-javascript.html", "Understanding the functions of JavaScript", "DOM, regular expressions, events, programming, modal boxes, debugging"],
          ["10-designing-web-pages.html", "Designing web pages", "wireframes, fonts, layout, accessibility, menus, testing"],
          ["11-the-semantic-web.html", "The semantic web", "semantic HTML, SEO, text meaning, figure, WAI-ARIA"]
        ]
      },
      {
        level: "A2", unit: "Unit 3", code: "WIT13", name: "Data, enabling and emerging technologies",
        pages: [
          ["12-manipulating-data.html", "Manipulating data", "data integrity, validation, normalisation, relational databases, Big Data"],
          ["13-enabling-technologies.html", "Enabling technologies", "virtualisation, distributed systems, HCI, cloud, encryption"],
          ["14-using-it-systems-in-organisations.html", "Using IT systems in organisations", "TP, CRM, MIS, ITS, expert systems, changeover, maintenance, disaster recovery"],
          ["15-systems-development.html", "Systems development", "project management, SMART, critical path, waterfall, agile, flow diagrams"],
          ["16-emerging-technologies.html", "Emerging technologies", "machine learning, VR, AR, Internet of Things"]
        ]
      },
      {
        level: "A2", unit: "Unit 4", code: "WIT14", name: "Relational database development",
        pages: [
          ["17-use-of-features-of-database-solutions.html", "Use of features of database solutions", "database applications, user needs, user experience, evaluating designs"],
          ["18-relational-database-concepts.html", "Relational database concepts", "tables, data types, keys, relationships, validation, data entry"],
          ["19-database-solutions.html", "Database solutions", "Tables, queries, reports, forms, macros, testing, evaluation"]
        ]
      }
    ],
    // notes:it-edexcel:end
    paperYears: '2019 to 2026',   // the sessions on the past papers page
    bank: [
      { name: 'Question bank', units: [
        ['1', 'IT systems, networks and data', 'AS'],
        ['2', 'Web development (HTML, CSS, JavaScript)', 'AS'],
        ['3', 'Data, enabling and emerging technologies', 'A2'],
        ['4', 'Relational database development', 'A2']
      ] }
    ]
  },

  // Computer Science is Cambridge International AS & A Level (CAIE 9618, and 9608 before it), not
  // Pearson: a question bank and past papers only, like IT. Its four "units" are its four papers.
  cs: {
    label: 'Computer Science',
    short: 'CS',            // on the menu bar and the subject tabs
    code: '9618',
    board: 'Cambridge',
    report: 'reports/Computer%20Science%20-%20Exam%20Study%20Report.md',
    unitPages: false,
    // notes:cs:start (written by tools/notes/build-cs-it-notes.py)
    notesHome: 'notes/cs/index.html',
    notesDir: 'notes/cs/',
    lab: true,
    notes: [
      {
        level: "AS", unit: "Paper 1", code: "9618/1", name: "Theory Fundamentals",
        pages: [
          ["01-information-representation.html", "Information representation", "binary, hexadecimal, images, sound, compression"],
          ["02-communication.html", "Communication", "networks, topologies, cloud, routers, Ethernet, IP addresses, DNS"],
          ["03-hardware.html", "Hardware", "devices, memory, storage, sensors, logic gates, truth tables"],
          ["04-processor-fundamentals.html", "Processor fundamentals", "CPU, registers, buses, interrupts, assembly language, bit manipulation"],
          ["05-system-software.html", "System software", "operating systems, utilities, libraries, compilers, interpreters, IDEs"],
          ["06-security-privacy-and-data-integrity.html", "Security, privacy and data integrity", "threats, encryption, firewalls, validation, verification, parity"],
          ["07-ethics-and-ownership.html", "Ethics and ownership", "ethics, copyright, software licences, AI impact and uses"],
          ["08-databases.html", "Databases", "relational model, keys, normalisation, DBMS, SQL"]
        ]
      },
      {
        level: "AS", unit: "Paper 2", code: "9618/2", name: "Fundamental Problem-solving and Programming Skills",
        pages: [
          ["09-algorithm-design-and-problem-solving.html", "Algorithm design and problem-solving", "abstraction, decomposition, flowcharts, pseudocode, stepwise refinement"],
          ["10-data-types-and-structures.html", "Data types and structures", "data types, records, arrays, files, stacks, queues, linked lists"],
          ["11-programming.html", "Programming", "pseudocode, variables, IF, CASE, loops, procedures, functions, parameters"],
          ["12-software-development.html", "Software development", "life cycles, structure charts, state diagrams, testing, maintenance"]
        ]
      },
      {
        level: "A2", unit: "Paper 3", code: "9618/3", name: "Advanced Theory",
        pages: [
          ["13-data-representation.html", "Data representation (A Level)", "user-defined types, file organisation, hashing, floating point"],
          ["14-communication-and-internet-technologies.html", "Communication and internet technologies", "protocols, TCP/IP layers, circuit and packet switching, routers"],
          ["15-hardware-and-virtual-machines.html", "Hardware and virtual machines", "RISC, CISC, parallel computers, virtual machines, logic circuits, K-maps"],
          ["16-system-software.html", "System software", "operating system, scheduling, paging, compilers, BNF, RPN"],
          ["17-security.html", "Security", "encryption, keys, SSL/TLS, certificates, digital signatures"],
          ["18-artificial-intelligence-ai.html", "Artificial Intelligence (AI)", "graphs, Dijkstra, A*, neural networks, machine learning"]
        ]
      },
      {
        level: "A2", unit: "Paper 4", code: "9618/4", name: "Practical: Further Problem-solving and Programming",
        pages: [
          ["19-computational-thinking-and-problem-solving.html", "Computational thinking and problem-solving", "searching, sorting, ADTs, Big O, recursion"],
          ["20-further-programming.html", "Further programming", "paradigms, OOP, declarative, files, exceptions"]
        ]
      }
    ],
    // notes:cs:end
    unitWord: 'Paper',      // its four papers stand where the other subjects have units
    paperYears: '2017 to 2025',   // the sessions on the past papers page
    bank: [
      { name: 'Question bank', units: [
        ['1', 'Theory Fundamentals', 'AS'],
        ['2', 'Fundamental Problem-solving and Programming Skills', 'AS'],
        ['3', 'Advanced Theory', 'A2'],
        ['4', 'Practical: Further Problem-solving and Programming', 'A2']
      ] }
    ]
  }
};
