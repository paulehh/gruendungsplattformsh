/**
 * English version of the default readiness model for organisations whose
 * default language is English (M7/M16). The structure (dimension keys, order,
 * 9 levels per dimension, number of criteria per level) must match
 * default-model.ts; a unit test checks this.
 */
import type { DefaultDimension } from './default-model'

const level = (
  title: string,
  description: string,
  criteria: string[],
): DefaultDimension['levels'][number] => ({
  title,
  description,
  criteria,
})

export const DEFAULT_MODEL_NAME_EN = 'Innovation readiness (default model)'
export const DEFAULT_MODEL_DESCRIPTION_EN =
  'Six dimensions with nine levels each, from the first idea to an established company. The assessment shows where a startup project stands and what is missing for the next level.'

export const DEFAULT_DIMENSIONS_EN: DefaultDimension[] = [
  {
    key: 'customer',
    name: 'Customers and market',
    shortName: 'Customers',
    description:
      'How well is it evidenced that customers have a real need, and that they are willing to buy?',
    levels: [
      level(
        'Problem hypothesis',
        'There is an initial assumption about which problem should be solved, and for whom.',
        ['The problem hypothesis is written down', 'The assumed target group is named'],
      ),
      level(
        'Target group narrowed down',
        'The problem and possible customer segments are described based on your own research.',
        [
          'Two to three customer segments are described',
          'Existing solutions and competitors have been researched',
        ],
      ),
      level(
        'First conversations',
        'First conversations with potential customers or users have taken place.',
        [
          'At least five conversations with people from the target group are documented',
          'Assumptions about the problem were reviewed and adjusted after the conversations',
        ],
      ),
      level(
        'Problem confirmed',
        'The problem is confirmed through systematic interviews and the most important customer segment is determined.',
        [
          'At least 15 interviews have been analysed',
          'A primary customer segment has been chosen and justified',
          'User, buyer and decision-maker are distinguished',
        ],
      ),
      level(
        'Interest in the solution evidenced',
        'Potential customers show demonstrable interest in the solution.',
        [
          'The value proposition has been tested with customers',
          'There are concrete expressions of interest (e.g. waiting list, letter of intent)',
          'Willingness to pay has been asked about',
        ],
      ),
      level('Pilot customers', 'First customers are testing the product under real conditions.', [
        'At least one pilot project is running or has been completed',
        'Feedback from pilot customers is fed into development in a structured way',
      ]),
      level(
        'First paying customers',
        'First sales have been made; reasons for buying and objections are known.',
        [
          'There is first revenue from paying customers',
          'The sales process is described',
          'Customer satisfaction is measured',
        ],
      ),
      level('Repeatable sales', 'Customers are won predictably; sales work in a repeatable way.', [
        'Several customers were won through the same channel',
        'Acquisition costs and closing rate are known',
        'There are reference customers',
      ]),
      level(
        'Established customer base',
        'A broad, growing customer base with stable customer relationships has been built.',
        [
          'Revenue has grown over several periods',
          'The repeat purchase or renewal rate is known and satisfactory',
          'Customer acquisition scales across several channels',
        ],
      ),
    ],
  },
  {
    key: 'technology',
    name: 'Technology and product',
    shortName: 'Technology',
    description: 'How far has the product or technology been developed and tested?',
    levels: [
      level(
        'Basic principle described',
        'The idea and the underlying operating principle are described.',
        [
          'The operating principle is documented in a way others can follow',
          'The state of the art has been roughly researched',
        ],
      ),
      level('Concept formulated', 'A technical or product concept is available.', [
        'The solution concept with its main components is sketched out',
        'The main technical risks are identified',
      ]),
      level(
        'Feasibility shown',
        'Critical functions have been demonstrated in an experiment or as a mock-up (proof of concept).',
        [
          'A proof of concept for the most critical function is available',
          'The results are documented',
        ],
      ),
      level('Prototype in the lab', 'A working prototype operates under laboratory conditions.', [
        'The components are integrated into a running prototype',
        'Test results under laboratory conditions are available',
      ]),
      level(
        'Prototype in a relevant environment',
        'The prototype has been tested in an environment close to real use.',
        [
          'A test in an environment close to real use has been carried out',
          'The requirements from the users’ perspective are recorded as a specification',
        ],
      ),
      level(
        'Demonstrator with users',
        'A demonstrator or beta version is being tried out by first users.',
        [
          'A beta version or demonstrator is in use with external users',
          'The feedback has been analysed and prioritised',
        ],
      ),
      level('Use in real operation', 'The product works in real use with pilot users.', [
        'The pilot runs under real conditions over an extended period',
        'Reliability and performance data have been measured',
      ]),
      level(
        'Product complete and tested',
        'The product is complete, qualified and released for the market.',
        [
          'All required tests and approvals have been completed',
          'Production or operation is set up to be reproducible',
          'Support and maintenance processes are defined',
        ],
      ),
      level(
        'Proven in the market',
        'The product is proven in regular operation and is continuously developed further.',
        [
          'The product is in regular operation with several customers',
          'There is a product roadmap and a release process',
        ],
      ),
    ],
  },
  {
    key: 'business_model',
    name: 'Business model',
    shortName: 'Business model',
    description: 'How robust is the answer to how the project will earn money in the long term?',
    levels: [
      level('First idea', 'There is a vague notion of how the idea could create value.', [
        'The benefit of the solution is stated in one sentence',
        'Possible revenue sources are noted',
      ]),
      level(
        'Business model sketched',
        'A first business model is described, e.g. as a business model canvas.',
        [
          'All fields of a business model canvas are filled in',
          'The most important assumptions are marked as hypotheses',
        ],
      ),
      level(
        'Market and competition analysed',
        'Market size, competition and your own positioning have been estimated.',
        [
          'The market potential is estimated in a comprehensible way',
          'A competitor comparison with a unique selling point is available',
        ],
      ),
      level(
        'Core assumptions tested',
        'The most critical assumptions of the business model have been tested with customers and partners.',
        [
          'The value proposition and revenue model were tested in conversations',
          'A first calculation of prices and costs is available',
        ],
      ),
      level(
        'Economic viability plausible',
        'A first financial plan shows that the model can be viable.',
        [
          'The pricing model is defined and justified',
          'A three-year financial plan is available',
          'The most important partners and suppliers are identified',
        ],
      ),
      level(
        'Confirmed in the pilot',
        'The business model has been tried out in practice with first customers.',
        [
          'Pilot customers accept the price and scope of service',
          'The cost per customer or unit is known from the pilot',
        ],
      ),
      level(
        'First revenue according to the model',
        'Revenue is generated in the way the business model intends.',
        [
          'Revenue comes from the planned revenue model',
          'The contribution margin per sale is positive, or the path to it is evidenced',
        ],
      ),
      level('Scalability evidenced', 'Key figures show that the model can grow.', [
        'Key metrics (e.g. customer lifetime value, acquisition costs) are measured regularly',
        'Processes and partnerships can support many times today’s volume',
      ]),
      level(
        'Viable business',
        'The business model is profitable or reliably funded, and it is growing.',
        ['There is predictable recurring revenue', 'Profit and liquidity targets are being met'],
      ),
    ],
  },
  {
    key: 'ip',
    name: 'IP rights',
    shortName: 'IP rights',
    description:
      'How well is the intellectual property clarified, protected and usable for the project?',
    levels: [
      level(
        'Awareness',
        'It is known that intellectual property may play a role for the project.',
        [
          'Your own results that may need protection are listed',
          'Publications before a possible filing are avoided',
        ],
      ),
      level(
        'Protectable subject matter identified',
        'Possible subject matter for protection and suitable types of IP rights are named.',
        [
          'Inventions, trademarks, designs, software and know-how are recorded',
          'Suitable types of IP rights are assessed for each item',
        ],
      ),
      level(
        'Rights clarified',
        'It is clear who owns the rights (university, team, third parties).',
        [
          'An invention disclosure or clarification with the university has been completed',
          'The contributions of everyone involved are documented',
        ],
      ),
      level(
        'Search and strategy',
        'The state of the art has been researched; a first IP strategy is in place.',
        [
          'A patent or trademark prior art search has been carried out',
          'A first IP strategy has been discussed with specialists',
        ],
      ),
      level(
        'First filing',
        'First IP rights have been filed or deliberately protected as a trade secret.',
        [
          'A first filing (e.g. patent, trademark) has been submitted, or a confidentiality concept has been implemented',
          'Deadlines and costs are planned',
        ],
      ),
      level(
        'Freedom to operate checked',
        'It has been checked whether third-party IP rights stand in the way of commercialisation.',
        [
          'A freedom-to-operate assessment is available',
          'Rights of use (e.g. a licence from the university) have been negotiated',
        ],
      ),
      level(
        'Protection for core markets',
        'IP rights are being pursued for the most important markets; rights of use are secured by contract.',
        [
          'Follow-up filings for the core markets have been initiated',
          'A licence or assignment agreement has been concluded',
        ],
      ),
      level('IP rights granted', 'Key IP rights have been granted or registered.', [
        'At least one key IP right has been granted or registered',
        'The IP portfolio is reviewed regularly',
      ]),
      level('Active IP management', 'IP rights are actively managed, monitored and enforced.', [
        'Competitor monitoring is in place',
        'The IP strategy is part of the company strategy',
      ]),
    ],
  },
  {
    key: 'team',
    name: 'Team',
    shortName: 'Team',
    description:
      'Does the team have the skills, commitment and structure needed to carry out the project?',
    levels: [
      level(
        'Individual with an idea',
        'One person or a loose group pursues the idea on the side.',
        ['Motivation and available time are clarified', 'Missing skills are recognised'],
      ),
      level('Skills needed recognised', 'It is clear which skills the project requires.', [
        'The required skills are listed',
        'Gaps in the team are named',
      ]),
      level('Core team formed', 'A core team with complementary skills is working together.', [
        'At least two people are committed to working on the project',
        'Roles are provisionally allocated',
      ]),
      level(
        'Roles and goals clarified',
        'Roles, time commitment and shared goals have been discussed and recorded.',
        [
          'Roles and responsibilities are recorded in writing',
          'Expectations regarding shares, commitment and exit have been discussed',
        ],
      ),
      level(
        'Committed startup team',
        'The team works together on a committed basis; shares and decision-making are settled.',
        [
          'A draft shareholders’ agreement is available',
          'At least one person works full time on the project',
          'Mentors or an advisory board have been secured',
        ],
      ),
      level('Complete core team', 'All key skills are in the team or reliably involved.', [
        'Technology, sales and business management are covered',
        'Regular team and planning routines are established',
      ]),
      level('First employees', 'The team grows beyond the founders.', [
        'First employees or regular freelancers have been hired',
        'Employment contracts and pay (and equity, where applicable) are settled',
      ]),
      level('Management structure', 'Management and organisation can support a growing company.', [
        'Areas of responsibility with managers are defined',
        'Recruitment and onboarding follow a process',
      ]),
      level(
        'High-performing organisation',
        'A professional organisation continues to develop on its own.',
        [
          'Company culture and values are embedded',
          'Succession and cover for key roles are arranged',
        ],
      ),
    ],
  },
  {
    key: 'funding',
    name: 'Funding',
    shortName: 'Funding',
    description: 'Is the funding requirement known and the funding for the next steps secured?',
    levels: [
      level(
        'Need unclear',
        'Work is funded from your own resources; the funding requirement has not yet been determined.',
        [
          'Your own resources and available time are realistically assessed',
          'First cost items are noted',
        ],
      ),
      level(
        'Need estimated',
        'The funding requirement up to the next milestone is roughly estimated.',
        [
          'The costs up to the next milestone are calculated',
          'Possible sources of funding are collected',
        ],
      ),
      level(
        'Funding route chosen',
        'Suitable funding programmes and forms of financing have been selected.',
        [
          'Suitable funding programmes are identified and their requirements checked',
          'A timetable for applications is available',
        ],
      ),
      level('First funds applied for', 'An application or a first funding request has been made.', [
        'A funding application or financing request has been submitted',
        'The documents (concept paper, cost calculation) have been prepared',
      ]),
      level('Initial funding secured', 'The funding for the next development phase is secured.', [
        'Grants, a scholarship or own funds cover the next twelve months',
        'A financial plan with a liquidity forecast is maintained',
      ]),
      level(
        'Materials for investors',
        'Pitch materials and the financial plan are prepared for investors.',
        [
          'A pitch deck and financial model are available',
          'The capital required and the use of funds are justified',
          'First conversations with investors or banks have been held',
        ],
      ),
      level('Negotiations', 'Concrete financing negotiations are under way.', [
        'There is at least one concrete offer or term sheet',
        'The documents for due diligence are prepared',
      ]),
      level('Funding round closed', 'A funding round or equivalent financing has been completed.', [
        'The contracts are signed and the funds have been received',
        'Reporting to investors is set up',
      ]),
      level(
        'Sustainably funded',
        'The company funds itself from revenue or has secured access to growth capital.',
        [
          'Liquidity is secured for at least 18 months, or the company is profitable',
          'A funding strategy for further growth is available',
        ],
      ),
    ],
  },
]
